import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { CompaniesService } from '@/companies/services/companies.service';
import { Drink } from '@/drinks/entities/drink.entity';
import { CreatePackagingReturnDto } from '@/packaging/dto/packaging.dto';
import { PackagingReturn } from '@/packaging/entities/packaging-return.entity';
import { User } from '@/users/entities/user.entity';

export type PackagingBalance = {
  customerId: number | null;
  customerName: string;
  // set only without a customer, every such proforma owes on its own
  proformaId: number | null;
  drinkId: number;
  drinkName: string;
  quantity: number;
};

@Injectable()
export class PackagingService {
  constructor(
    @InjectRepository(Drink)
    private readonly drinkRepository: Repository<Drink>,
    private readonly companiesService: CompaniesService,
  ) {}

  /** The drinks with returnable packaging */
  findAll(user: User) {
    return this.findDrinks(user, true);
  }

  /** The drinks that can still be added */
  findOptions(user: User) {
    return this.findDrinks(user, false);
  }

  /** Turns the packaging of a drink on or off, what customers already owe stays */
  async setPackaging(drinkId: number, hasPackaging: boolean, user: User) {
    const drink = await this.drinkRepository.findOne({ where: { drinkId } });

    if (!drink) {
      throw new NotFoundException('Drink not found');
    }

    this.companiesService.assertCanAccess(user, drink.companyId);
    await this.drinkRepository.update({ drinkId }, { hasPackaging });

    return true;
  }

  private findDrinks(user: User, hasPackaging: boolean) {
    return this.drinkRepository.find({
      select: { drinkId: true, code: true, name: true },
      where: { companyId: user.companyId ?? -1, hasPackaging },
      order: { createdAt: 'DESC', drinkId: 'DESC' },
      loadEagerRelations: false,
    });
  }

  /** Who has to bring back what */
  findBalances(user: User) {
    return this.balances(this.drinkRepository.manager, user.companyId ?? -1);
  }

  /**
   * A customer brought packaging back
   * @throws BadRequestException if it is more than the customer owes
   */
  async addReturn(dto: CreatePackagingReturnDto, user: User) {
    const companyId = user.companyId ?? -1;

    await this.drinkRepository.manager.transaction(async (manager) => {
      // locked, so two returns at the same time can not both pass the check
      const drink = await manager.findOne(Drink, {
        where: { drinkId: dto.drinkId, companyId },
        withDeleted: true,
        loadEagerRelations: false,
        lock: { mode: 'pessimistic_write' },
      });

      if (!drink) {
        throw new NotFoundException('Drink not found');
      }

      const customerId = dto.customerId ?? null;
      const proformaId = customerId === null ? (dto.proformaId ?? null) : null;

      const [balance] = await this.balances(
        manager,
        companyId,
        dto.drinkId,
        customerId,
        proformaId,
      );

      if (dto.quantity > (balance?.quantity ?? 0)) {
        throw new BadRequestException(
          'The customer does not owe that much packaging.',
        );
      }

      await manager.insert(PackagingReturn, {
        ...dto,
        customerId,
        proformaId,
        companyId,
        createdById: user.userId,
      });
    });

    return true;
  }

  // a returned (cancelled) proforma does not count, without a customer each proforma owes on its own
  private balances(
    manager: EntityManager,
    companyId: number,
    drinkId: number | null = null,
    customerId: number | null = null,
    proformaId: number | null = null,
  ): Promise<PackagingBalance[]> {
    return manager.query(
      `SELECT t.customer_id AS "customerId", t.proforma_id AS "proformaId",
              COALESCE(c.name, t.typed_name, '-') AS "customerName",
              t.drink_id AS "drinkId", d.name AS "drinkName",
              SUM(t.quantity)::int AS "quantity"
       FROM (
         SELECT pr.customer_id,
                CASE WHEN pr.customer_id IS NULL THEN pr.proforma_id END AS proforma_id,
                CASE WHEN pr.customer_id IS NULL THEN pr.customer_name END AS typed_name,
                i.drink_id, i.quantity, pr.created_at
         FROM proforma_items i
         JOIN proformas pr ON pr.proforma_id = i.proforma_id
         WHERE pr.company_id = $1 AND pr.status <> 'returned' AND pr.deleted_at IS NULL
           AND i.has_packaging
         UNION ALL
         -- a customer chosen on the proforma later takes its returns too
         SELECT CASE WHEN r.proforma_id IS NULL THEN r.customer_id ELSE pr.customer_id END,
                CASE WHEN pr.customer_id IS NULL THEN pr.proforma_id END,
                CASE WHEN pr.customer_id IS NULL THEN pr.customer_name END,
                r.drink_id, -r.quantity, NULL
         FROM packaging_returns r
         LEFT JOIN proformas pr ON pr.proforma_id = r.proforma_id
         WHERE r.company_id = $1
           AND (r.proforma_id IS NULL OR (pr.status <> 'returned' AND pr.deleted_at IS NULL))
       ) t
       LEFT JOIN customers c ON c.customer_id = t.customer_id
       JOIN drinks d ON d.drink_id = t.drink_id
       WHERE ($2::int IS NULL OR t.drink_id = $2)
         AND ($3::int IS NULL OR t.customer_id = $3)
         AND ($4::int IS NULL OR t.proforma_id = $4)
       GROUP BY t.customer_id, c.name, t.proforma_id, t.typed_name, t.drink_id, d.name
       HAVING SUM(t.quantity) <> 0
       ORDER BY MAX(t.created_at) DESC NULLS LAST, t.proforma_id DESC, t.drink_id DESC`,
      [companyId, drinkId, customerId, proformaId],
    );
  }
}
