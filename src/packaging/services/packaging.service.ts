import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { paginate, Pagination } from 'nestjs-typeorm-paginate';
import { EntityManager, Repository } from 'typeorm';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { CompaniesService } from '@/companies/services/companies.service';
import { Product } from '@/products/entities/product.entity';
import { FindBalancesDto } from '@/packaging/dto/find-balances.dto';
import { CreatePackagingReturnDto } from '@/packaging/dto/packaging.dto';
import { PackagingReturn } from '@/packaging/entities/packaging-return.entity';
import { User } from '@/users/entities/user.entity';

export type PackagingBalance = {
  customerId: number | null;
  customerName: string;
  // set only without a customer, every such proforma owes on its own
  proformaId: number | null;
  productId: number;
  productName: string;
  quantity: number;
};

type BalanceFilter = {
  productId?: number | null;
  customerId?: number | null;
  proformaId?: number | null;
  customerName?: string | null;
};

@Injectable()
export class PackagingService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly companiesService: CompaniesService,
  ) {}

  /** A page of the products with returnable packaging */
  findAll(user: User, query: PaginationQueryDto) {
    return paginate(this.productRepository, query, this.productsOf(user, true));
  }

  /** The products that can still be added */
  findOptions(user: User) {
    return this.productRepository.find(this.productsOf(user, false));
  }

  /** Turns the packaging of a product on or off, what customers already owe stays */
  async setPackaging(productId: number, hasPackaging: boolean, user: User) {
    const product = await this.productRepository.findOne({
      where: { productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    this.companiesService.assertCanAccess(user, product.companyId);
    await this.productRepository.update({ productId }, { hasPackaging });

    return true;
  }

  private productsOf(user: User, hasPackaging: boolean) {
    return {
      select: { productId: true, code: true, name: true },
      where: { companyId: user.companyId ?? -1, hasPackaging },
      order: { createdAt: 'DESC' as const, productId: 'DESC' as const },
      loadEagerRelations: false,
    };
  }

  /** A page of who has to bring back what, optionally of one buyer and one product */
  async findBalances(user: User, query: FindBalancesDto) {
    const { page, limit } = query;
    const { sql, params } = this.balancesQuery(user.companyId ?? -1, {
      productId: query.productId,
      customerName: query.customerName,
      customerId: query.customerId,
    });
    const { manager } = this.productRepository;
    const [items, [{ total }]] = await Promise.all([
      manager.query<PackagingBalance[]>(`${sql} LIMIT $6 OFFSET $7`, [
        ...params,
        limit,
        (page - 1) * limit,
      ]),
      manager.query<{ total: number }[]>(
        `SELECT COUNT(*)::int AS "total" FROM (${sql}) balances`,
        params,
      ),
    ]);

    return new Pagination(items, {
      totalItems: total,
      itemCount: items.length,
      itemsPerPage: limit,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    });
  }

  /** The buyers and the products something is owed for: the options of the two filters */
  async findBalanceFilters(user: User) {
    const balances = await this.balances(
      this.productRepository.manager,
      user.companyId ?? -1,
    );
    const products = new Map(balances.map((b) => [b.productId, b.productName]));
    const byName = (a: string, b: string) => a.localeCompare(b);

    return {
      buyers: [...new Set(balances.map((b) => b.customerName))].sort(byName),
      products: [...products]
        .map(([productId, name]) => ({ productId, name }))
        .sort((a, b) => byName(a.name, b.name)),
    };
  }

  /**
   * A customer brought packaging back
   * @throws BadRequestException if it is more than the customer owes
   */
  async addReturn(dto: CreatePackagingReturnDto, user: User) {
    const companyId = user.companyId ?? -1;

    await this.productRepository.manager.transaction(async (manager) => {
      // locked, so two returns at the same time can not both pass the check
      const product = await manager.findOne(Product, {
        where: { productId: dto.productId, companyId },
        withDeleted: true,
        loadEagerRelations: false,
        lock: { mode: 'pessimistic_write' },
      });

      if (!product) {
        throw new NotFoundException('Product not found');
      }

      const customerId = dto.customerId ?? null;
      const proformaId = customerId === null ? (dto.proformaId ?? null) : null;

      const [balance] = await this.balances(manager, companyId, {
        productId: dto.productId,
        customerId,
        proformaId,
      });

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
    filter: BalanceFilter = {},
  ): Promise<PackagingBalance[]> {
    const { sql, params } = this.balancesQuery(companyId, filter);

    return manager.query(sql, params);
  }

  private balancesQuery(
    companyId: number,
    { productId, customerId, proformaId, customerName }: BalanceFilter,
  ) {
    return {
      sql: `SELECT t.customer_id AS "customerId", t.proforma_id AS "proformaId",
              COALESCE(c.name, t.typed_name, '-') AS "customerName",
              t.product_id AS "productId", d.name AS "productName",
              SUM(t.quantity)::int AS "quantity"
       FROM (
         SELECT pr.customer_id,
                CASE WHEN pr.customer_id IS NULL THEN pr.proforma_id END AS proforma_id,
                CASE WHEN pr.customer_id IS NULL THEN pr.customer_name END AS typed_name,
                i.product_id, i.quantity, pr.created_at
         FROM proforma_items i
         JOIN proformas pr ON pr.proforma_id = i.proforma_id
         WHERE pr.company_id = $1 AND pr.status <> 'returned' AND pr.deleted_at IS NULL
           AND i.has_packaging
         UNION ALL
         -- a customer chosen on the proforma later takes its returns too
         SELECT CASE WHEN r.proforma_id IS NULL THEN r.customer_id ELSE pr.customer_id END,
                CASE WHEN pr.customer_id IS NULL THEN pr.proforma_id END,
                CASE WHEN pr.customer_id IS NULL THEN pr.customer_name END,
                r.product_id, -r.quantity, NULL
         FROM packaging_returns r
         LEFT JOIN proformas pr ON pr.proforma_id = r.proforma_id
         WHERE r.company_id = $1
           AND (r.proforma_id IS NULL OR (pr.status <> 'returned' AND pr.deleted_at IS NULL))
       ) t
       LEFT JOIN customers c ON c.customer_id = t.customer_id
       JOIN products d ON d.product_id = t.product_id
       WHERE ($2::int IS NULL OR t.product_id = $2)
         AND ($3::int IS NULL OR t.customer_id = $3)
         AND ($4::int IS NULL OR t.proforma_id = $4)
         AND ($5::text IS NULL OR COALESCE(c.name, t.typed_name, '-') = $5)
       GROUP BY t.customer_id, c.name, t.proforma_id, t.typed_name, t.product_id, d.name
       HAVING SUM(t.quantity) <> 0
       ORDER BY MAX(t.created_at) DESC NULLS LAST, t.proforma_id DESC, t.product_id DESC`,
      params: [
        companyId,
        productId ?? null,
        customerId ?? null,
        proformaId ?? null,
        customerName ?? null,
      ],
    };
  }
}
