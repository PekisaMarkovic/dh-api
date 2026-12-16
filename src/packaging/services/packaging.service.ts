import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { CompaniesService } from '@/companies/services/companies.service';
import { Customer } from '@/customers/entities/customer.entity';
import { Drink } from '@/drinks/entities/drink.entity';
import { CreatePackagingReturnDto } from '@/packaging/dto/packaging.dto';
import { PackagingReturn } from '@/packaging/entities/packaging-return.entity';
import { User } from '@/users/entities/user.entity';

export type PackagingBalance = {
  customerId: number;
  customerName: string;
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
      order: { name: 'ASC', drinkId: 'ASC' },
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
      const customer = await manager.findOne(Customer, {
        where: { customerId: dto.customerId, companyId },
        withDeleted: true,
        lock: { mode: 'pessimistic_write' },
      });

      if (!customer) {
        throw new NotFoundException('Customer not found');
      }

      const [balance] = await this.balances(
        manager,
        companyId,
        dto.customerId,
        dto.drinkId,
      );

      if (dto.quantity > (balance?.quantity ?? 0)) {
        throw new BadRequestException(
          'The customer does not owe that much packaging.',
        );
      }

      await manager.insert(PackagingReturn, {
        ...dto,
        companyId,
        createdById: user.userId,
      });
    });

    return true;
  }

  // a returned (cancelled) proforma does not count, a proforma without a customer is not tracked
  private balances(
    manager: EntityManager,
    companyId: number,
    customerId: number | null = null,
    drinkId: number | null = null,
  ): Promise<PackagingBalance[]> {
    return manager.query(
      `SELECT t.customer_id AS "customerId", c.name AS "customerName",
              t.drink_id AS "drinkId", d.name AS "drinkName",
              SUM(t.quantity)::int AS "quantity"
       FROM (
         SELECT pr.customer_id, i.drink_id, i.quantity
         FROM proforma_items i
         JOIN proformas pr ON pr.proforma_id = i.proforma_id
         WHERE pr.company_id = $1 AND pr.status <> 'returned' AND pr.deleted_at IS NULL
           AND pr.customer_id IS NOT NULL AND i.has_packaging
         UNION ALL
         SELECT customer_id, drink_id, -quantity
         FROM packaging_returns WHERE company_id = $1
       ) t
       JOIN customers c ON c.customer_id = t.customer_id
       JOIN drinks d ON d.drink_id = t.drink_id
       WHERE ($2::int IS NULL OR t.customer_id = $2)
         AND ($3::int IS NULL OR t.drink_id = $3)
       GROUP BY t.customer_id, c.name, t.drink_id, d.name
       HAVING SUM(t.quantity) <> 0
       ORDER BY c.name, d.name`,
      [companyId, customerId, drinkId],
    );
  }
}
