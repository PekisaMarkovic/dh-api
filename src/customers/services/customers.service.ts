import { paginate, Pagination } from 'nestjs-typeorm-paginate';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { User } from '@/users/entities/user.entity';
import { Customer } from '@/customers/entities/customer.entity';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { toLikePattern } from '@/common/helpers';
import { CompaniesService } from '@/companies/services/companies.service';
import {
  CreateCustomerDto,
  UpdateCustomerDto,
} from '@/customers/dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    private readonly companiesService: CompaniesService,
  ) {}

  /**
   * A page of the customers of the company of the user, newest first,
   * with the amount in active proformas and the amount of the paid ones
   */
  async findAll(user: User, query: PaginationQueryDto) {
    const pattern = toLikePattern(query.search);

    const page = await paginate(this.customerRepository, query, {
      // name OR code
      where: pattern
        ? [
            { companyId: user.companyId ?? -1, name: ILike(pattern) },
            { companyId: user.companyId ?? -1, code: ILike(pattern) },
          ]
        : { companyId: user.companyId ?? -1 },
      order: { createdAt: 'DESC', customerId: 'DESC' },
    });

    const ids = page.items.map((customer) => customer.customerId);
    const sums: { customerId: number; inProformas: string; paid: string }[] =
      ids.length
        ? await this.customerRepository.manager
            .createQueryBuilder(Proforma, 'p')
            .select('p.customerId', 'customerId')
            .addSelect(
              'COALESCE(SUM(p.total) FILTER (WHERE p.status = :active), 0)',
              'inProformas',
            )
            .addSelect(
              'COALESCE(SUM(p.total) FILTER (WHERE p.status = :paid), 0)',
              'paid',
            )
            .where('p.customerId IN (:...ids)', { ids })
            .setParameters({
              active: ProformaStatusEnums.ACTIVE,
              paid: ProformaStatusEnums.PAID,
            })
            .groupBy('p.customerId')
            .getRawMany()
        : [];
    const sumById = new Map(sums.map((row) => [Number(row.customerId), row]));

    const rows = page.items.map((customer) => {
      const sum = sumById.get(customer.customerId);

      // the totals already include VAT (prices are entered with VAT)
      return {
        ...customer,
        inProformas: Number(sum?.inProformas ?? 0),
        paid: Number(sum?.paid ?? 0),
      };
    });

    return new Pagination(rows, page.meta, page.links);
  }

  /**
   * Only id and name of all the customers, for the select of a proforma
   */
  findOptions(user: User) {
    return this.customerRepository.find({
      select: { customerId: true, name: true },
      where: { companyId: user.companyId ?? -1 },
      order: { createdAt: 'DESC', customerId: 'DESC' },
    });
  }

  async findOne(customerId: number, user?: User) {
    const customer = await this.customerRepository.findOne({
      where: { customerId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    if (user) {
      this.companiesService.assertCanAccess(user, customer.companyId);
    }

    return customer;
  }

  /** What is on the proformas of one status of the customer, summed per product (amounts include VAT) */
  async findProducts(
    customerId: number,
    status: ProformaStatusEnums,
    user: User,
  ) {
    // 404 / 403 if the customer is missing or belongs to another company
    const { companyId } = await this.findOne(customerId, user);
    const rows: {
      productId: number | null;
      name: string;
      quantity: number;
      amount: string;
    }[] = await this.customerRepository.manager.query(
      `SELECT i.product_id AS "productId", i.name, SUM(i.quantity)::int AS "quantity",
              SUM(i.line_total) AS "amount"
       FROM proforma_items i
       JOIN proformas p ON p.proforma_id = i.proforma_id
       WHERE p.company_id = $1 AND p.customer_id = $2 AND p.status = $3 AND p.deleted_at IS NULL
       GROUP BY i.product_id, i.name
       ORDER BY MAX(p.created_at) DESC, i.product_id DESC`,
      [companyId, customerId, status],
    );

    return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
  }

  async create(dto: CreateCustomerDto, user: User) {
    if (!user.companyId) {
      throw new BadRequestException(
        'You have to be in a company to add customers.',
      );
    }

    await this.assertNameIsFree(dto.name, user.companyId);
    await this.assertCodeIsFree(dto.code, user.companyId);

    return this.customerRepository.save(
      this.customerRepository.create({ ...dto, companyId: user.companyId }),
    );
  }

  async update(customerId: number, dto: UpdateCustomerDto, user: User) {
    const customer = await this.findOne(customerId, user);

    if (dto.name !== undefined && dto.name !== customer.name) {
      await this.assertNameIsFree(dto.name, customer.companyId, customerId);
    }

    if (dto.code && dto.code !== customer.code) {
      await this.assertCodeIsFree(dto.code, customer.companyId, customerId);
    }

    Object.assign(customer, dto);

    return this.customerRepository.save(customer);
  }

  /**
   * Soft delete. Proformas keep the name that was on them.
   */
  async remove(customerId: number, user: User) {
    await this.findOne(customerId, user);
    await this.customerRepository.softDelete({ customerId });

    return true;
  }

  /**
   * The customer code has to be unique inside the company
   * @throws ConflictException if another customer already has the code
   */
  private async assertCodeIsFree(
    code: string,
    companyId: number,
    exceptCustomerId?: number,
  ) {
    const same = await this.customerRepository.findOne({
      where: { code, companyId },
    });

    if (same && same.customerId !== exceptCustomerId) {
      throw new ConflictException('A customer with this code already exists.');
    }
  }

  /**
   * Two customers of one company can not have the same name (upper/lower case does not matter)
   * @throws ConflictException if the name is taken
   */
  private async assertNameIsFree(
    name: string,
    companyId: number,
    exceptCustomerId?: number,
  ) {
    // % and _ are wildcards in ILIKE, here they are just letters
    const exactName = name.replace(/[\\%_]/g, '\\$&');
    const sameName = await this.customerRepository.find({
      where: { companyId, name: ILike(exactName) },
    });

    if (sameName.some((customer) => customer.customerId !== exceptCustomerId)) {
      throw new ConflictException('A customer with this name already exists.');
    }
  }
}
