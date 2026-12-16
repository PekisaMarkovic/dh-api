import { paginate, Pagination } from 'nestjs-typeorm-paginate';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  Repository,
} from 'typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaItem } from '@/proformas/entities/proforma-item.entity';
import { Drink } from '@/drinks/entities/drink.entity';
import { User } from '@/users/entities/user.entity';
import { WarehousesService } from '@/warehouses/services/warehouses.service';
import { CustomersService } from '@/customers/services/customers.service';
import { CompaniesService } from '@/companies/services/companies.service';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { PdfService } from '@/pdf/services/pdf.service';
import { NotificationsService } from '@/notifications/services/notifications.service';
import { FindProformasDto } from '@/proformas/dto/find-proformas.dto';
import { toLikePattern } from '@/common/helpers';
import {
  CreateProformaDto,
  CreateProformaItemDto,
  UpdateProformaDto,
} from '@/proformas/dto/proforma.dto';
import { lineTotalCents, vatSummary } from '@/common/helpers/money.helpers';

// money is calculated in cents so 0.1 + 0.2 style errors never reach the total
const fromCents = (cents: number) => cents / 100;

const withNumber = (proforma: Proforma) => ({
  ...proforma,
  number: `PR-${String(proforma.proformaId).padStart(6, '0')}`,
});

@Injectable()
export class ProformasService {
  private readonly logger = new Logger(ProformasService.name);

  constructor(
    @InjectRepository(Proforma)
    private readonly proformaRepository: Repository<Proforma>,
    private readonly warehousesService: WarehousesService,
    private readonly customersService: CustomersService,
    private readonly companiesService: CompaniesService,
    private readonly pdfService: PdfService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Create a proforma from drinks of ONE warehouse.
   * The quantity is taken off the stock, the stock can go below zero (it is shown in red).
   */
  async create(dto: CreateProformaDto, user: User) {
    // 404 / 403 if the warehouse is missing or belongs to another company
    const warehouse = await this.warehousesService.findOne(
      dto.warehouseId,
      user,
    );

    // 404 / 403 if the customer is missing or belongs to another company
    const customer = dto.customerId
      ? await this.customersService.findOne(dto.customerId, user)
      : null;

    const drinkIds = dto.items.map((item) => item.drinkId);

    if (new Set(drinkIds).size !== drinkIds.length) {
      throw new BadRequestException('Each drink can be added only once');
    }

    const { saved, stockChanges } =
      await this.proformaRepository.manager.transaction(async (manager) => {
        // lock the drinks, so two proformas at the same time can not sell the same stock
        const drinks = await manager.find(Drink, {
          where: { drinkId: In(drinkIds), warehouseId: warehouse.warehouseId },
          order: { drinkId: 'ASC' },
          // the image is a LEFT JOIN, Postgres can not lock the nullable side of it
          loadEagerRelations: false,
          lock: { mode: 'pessimistic_write' },
        });
        const drinkById = new Map(
          drinks.map((drink) => [drink.drinkId, drink]),
        );

        const { items, totalCents } = this.buildItems(dto.items, drinkById);

        for (const line of dto.items) {
          await manager.decrement(
            Drink,
            { drinkId: line.drinkId },
            'quantity',
            line.quantity,
          );
        }

        const saved = await manager.save(
          manager.create(Proforma, {
            companyId: warehouse.companyId,
            warehouseId: warehouse.warehouseId,
            createdById: user.userId,
            customerId: customer?.customerId ?? null,
            customerName: customer?.name ?? (dto.customerName?.trim() || null),
            total: fromCents(totalCents),
            status: ProformaStatusEnums.ACTIVE,
            items,
          }),
        );
        const stockChanges = dto.items.map((line) => {
          const drink = drinkById.get(line.drinkId)!;

          return { drink, quantityAfter: drink.quantity - line.quantity };
        });

        return { saved, stockChanges };
      });

    // after the commit, a failed transaction reports nothing
    await this.notificationsService.notifyStockDrops(
      warehouse.companyId,
      stockChanges,
    );

    return this.findOne(saved.proformaId, user);
  }

  /**
   * The lines of a proforma, name and code are copied from the drink and the price
   * can be changed for this proforma only (the drink itself keeps its price).
   * @throws BadRequestException if a drink is not in the warehouse
   */
  private buildItems(
    lines: CreateProformaItemDto[],
    drinkById: Map<number, Drink>,
    soldPackaging = new Map<number | null, boolean>(),
  ) {
    let totalCents = 0;
    const items = lines.map((line) => {
      const drink = drinkById.get(line.drinkId);

      if (!drink) {
        throw new BadRequestException(
          `Drink ${line.drinkId} is not in this warehouse`,
        );
      }

      const unitPrice = line.unitPrice ?? drink.price;
      const discountPercent = line.discountPercent ?? 0;
      const lineCents = lineTotalCents(
        unitPrice,
        line.quantity,
        discountPercent,
      );
      totalCents += lineCents;

      return Object.assign(new ProformaItem(), {
        drinkId: drink.drinkId,
        code: drink.code,
        name: drink.name,
        unitPrice,
        quantity: line.quantity,
        discountPercent,
        hasPackaging: soldPackaging.get(drink.drinkId) ?? drink.hasPackaging,
        lineTotal: fromCents(lineCents),
      });
    });

    return { items, totalCents };
  }

  /**
   * Change the buyer and the items of a proforma that is still active.
   * The stock is corrected by the difference to the old items, in one transaction.
   */
  async update(proformaId: number, dto: UpdateProformaDto, user: User) {
    const drinkIds = dto.items.map((item) => item.drinkId);

    if (new Set(drinkIds).size !== drinkIds.length) {
      throw new BadRequestException('Each drink can be added only once');
    }

    // 404 / 403 if the customer is missing or belongs to another company
    const customer = dto.customerId
      ? await this.customersService.findOne(dto.customerId, user)
      : null;

    const { companyId, stockChanges } =
      await this.proformaRepository.manager.transaction(async (manager) => {
        // lock the proforma so it can not be changed and returned at the same time
        const proforma = await manager.findOne(Proforma, {
          where: { proformaId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!proforma) {
          throw new NotFoundException('Proforma not found');
        }

        this.companiesService.assertCanAccess(user, proforma.companyId);

        if (proforma.status !== ProformaStatusEnums.ACTIVE) {
          throw new ConflictException('Only an active proforma can be changed');
        }

        const oldItems = await manager.find(ProformaItem, {
          where: { proformaId },
        });

        // lock the old and the new drinks, in the same order as create() does
        const lockIds = [
          ...new Set([
            ...drinkIds,
            ...oldItems.flatMap((item) =>
              item.drinkId === null ? [] : [item.drinkId],
            ),
          ]),
        ];
        const drinks = await manager.find(Drink, {
          where: { drinkId: In(lockIds), warehouseId: proforma.warehouseId },
          order: { drinkId: 'ASC' },
          loadEagerRelations: false,
          lock: { mode: 'pessimistic_write' },
        });
        const drinkById = new Map(
          drinks.map((drink) => [drink.drinkId, drink]),
        );

        // a line that stays keeps the packaging it was sold with
        const { items, totalCents } = this.buildItems(
          dto.items,
          drinkById,
          new Map(oldItems.map((item) => [item.drinkId, item.hasPackaging])),
        );

        // stock change per drink: what was sold before minus what is sold now
        const delta = new Map<number, number>();

        for (const item of oldItems) {
          if (item.drinkId === null) continue;
          delta.set(
            item.drinkId,
            (delta.get(item.drinkId) ?? 0) + item.quantity,
          );
        }

        for (const line of dto.items) {
          delta.set(
            line.drinkId,
            (delta.get(line.drinkId) ?? 0) - line.quantity,
          );
        }

        const stockChanges: { drink: Drink; quantityAfter: number }[] = [];

        for (const [drinkId, change] of delta) {
          const drink = drinkById.get(drinkId);

          // a drink that was deleted in the meantime has nothing to correct
          if (change === 0 || !drink) continue;

          await manager.increment(Drink, { drinkId }, 'quantity', change);
          stockChanges.push({ drink, quantityAfter: drink.quantity + change });
        }

        await manager.delete(ProformaItem, { proformaId });
        await manager.save(
          items.map((item) => Object.assign(item, { proformaId })),
        );

        const customerPatch =
          dto.customerId === undefined && dto.customerName === undefined
            ? {}
            : {
                customerId: customer?.customerId ?? null,
                customerName:
                  customer?.name ?? (dto.customerName?.trim() || null),
              };

        await manager.update(
          Proforma,
          { proformaId },
          { ...customerPatch, total: fromCents(totalCents) },
        );

        return { companyId: proforma.companyId, stockChanges };
      });

    await this.notificationsService.notifyStockDrops(companyId, stockChanges);

    return this.findOne(proformaId, user);
  }

  /**
   * A page of the proformas of the company of the user, newest first (without items).
   * The search finds the number (PR-000012 or just 12), the buyer and the warehouse.
   */
  async findAll(user: User, query: FindProformasDto) {
    const base: FindOptionsWhere<Proforma> = {
      companyId: user.companyId ?? -1,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const pattern = toLikePattern(query.search);
    const digits = query.search?.replace(/\D/g, '');
    const where: FindOptionsWhere<Proforma>[] = pattern
      ? [
          { ...base, customerName: ILike(pattern) },
          { ...base, warehouse: { name: ILike(pattern) } },
          // the number is made of the id, e.g. PR-000012
          ...(digits && digits.length <= 9
            ? [{ ...base, proformaId: Number(digits) }]
            : []),
        ]
      : [base];

    const page = await paginate(this.proformaRepository, query, {
      where,
      relations: ['items', 'warehouse', 'createdBy'],
      order: { createdAt: 'DESC', proformaId: 'DESC' },
    });

    const rows = page.items.map((proforma) => {
      const { createdBy, warehouse, items, ...rest } = withNumber(proforma);

      return {
        ...rest,
        ...vatSummary(items.map((item) => item.lineTotal)),
        warehouseName: warehouse?.name ?? '',
        createdByName: createdBy
          ? `${createdBy.firstName} ${createdBy.lastName}`
          : '',
      };
    });

    return new Pagination(rows, page.meta);
  }

  async findOne(proformaId: number, user: User) {
    const proforma = await this.proformaRepository.findOne({
      where: { proformaId },
      relations: ['items', 'warehouse', 'createdBy'],
    });

    if (!proforma) {
      throw new NotFoundException('Proforma not found');
    }

    this.companiesService.assertCanAccess(user, proforma.companyId);

    const { warehouse, createdBy, ...rest } = withNumber(proforma);

    rest.items.sort((a, b) => a.proformaItemId - b.proformaItemId);

    return {
      ...rest,
      ...vatSummary(rest.items.map((item) => item.lineTotal)),
      warehouseName: warehouse?.name ?? '',
      createdByName: createdBy
        ? `${createdBy.firstName} ${createdBy.lastName}`
        : '',
    };
  }

  /**
   * Puts the drinks of a proforma back on the stock, e.g. when it was made by mistake.
   * Can be done only once. Drinks that were deleted in the meantime are skipped.
   */
  async returnToStock(proformaId: number, user: User) {
    await this.proformaRepository.manager.transaction(async (manager) => {
      await this.lockActive(manager, proformaId, user);

      const items = await manager.find(ProformaItem, { where: { proformaId } });

      for (const item of items) {
        if (item.drinkId === null) continue;

        await manager.increment(
          Drink,
          { drinkId: item.drinkId },
          'quantity',
          item.quantity,
        );
      }

      await manager.update(
        Proforma,
        { proformaId },
        {
          status: ProformaStatusEnums.RETURNED,
          returnedAt: new Date(),
          returnedById: user.userId,
        },
      );
    });

    return this.findOne(proformaId, user);
  }

  /**
   * Marks an active proforma as paid, the drinks stay off the stock.
   */
  async markPaid(proformaId: number, user: User) {
    await this.proformaRepository.manager.transaction(async (manager) => {
      await this.lockActive(manager, proformaId, user);

      await manager.update(
        Proforma,
        { proformaId },
        {
          status: ProformaStatusEnums.PAID,
          paidAt: new Date(),
          paidById: user.userId,
        },
      );
    });

    return this.findOne(proformaId, user);
  }

  /**
   * Locks the proforma so it can not be returned or paid twice at the same time.
   * @throws ConflictException if it is already returned or paid
   */
  private async lockActive(
    manager: EntityManager,
    proformaId: number,
    user: User,
  ) {
    const proforma = await manager.findOne(Proforma, {
      where: { proformaId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!proforma) {
      throw new NotFoundException('Proforma not found');
    }

    this.companiesService.assertCanAccess(user, proforma.companyId);

    if (proforma.status !== ProformaStatusEnums.ACTIVE) {
      throw new ConflictException(`Proforma is already ${proforma.status}`);
    }

    return proforma;
  }

  /**
   * The proforma as a PDF file
   */
  async createPdf(proformaId: number, user: User) {
    const proforma = await this.findOne(proformaId, user);
    // the data of the seller is printed from the company of the proforma
    const company = await this.companiesService.findOne(proforma.companyId);

    try {
      const buffer = await this.pdfService.renderProforma({
        seller: {
          name: company.name,
          street: company.street,
          city: company.city,
          pib: company.pib,
          registrationNumber: company.registrationNumber,
          phone: company.phone,
          bankAccount: company.bankAccount,
        },
        // TODO: a counter that restarts every year, now it is "<proformaId>/<yy>" like 40/26
        documentNumber: `${proforma.proformaId}/${String(new Date(proforma.createdAt).getFullYear()).slice(-2)}`,
        createdAt: proforma.createdAt,
        warehouseId: proforma.warehouseId,
        warehouseName: proforma.warehouseName,
        customerName: proforma.customerName,
        // the name from the company profile if it is set, else the employee who made it
        createdByName: company.invoiceName || proforma.createdByName,
        total: proforma.total,
        items: proforma.items,
      });

      return { buffer, filename: `${proforma.number}.pdf` };
    } catch (error) {
      // say what went wrong instead of an empty "Internal server error"
      this.logger.error(
        `Could not create the PDF of proforma ${proformaId}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        `Could not create the PDF: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }
}
