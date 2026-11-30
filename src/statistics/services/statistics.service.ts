import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { User } from '@/users/entities/user.entity';
import { DateRangeQueryDto } from '@/statistics/dto/statistics.dto';

/**
 * Read only numbers for following the business (charts, KPIs), nothing is changed here
 */
@Injectable()
export class StatisticsService {
  constructor(
    @InjectRepository(Proforma)
    private readonly proformaRepository: Repository<Proforma>,
  ) {}

  /**
   * What was issued, paid and is still to be paid (active) in the proformas made
   * between the two days, and the 5 buyers that owe the most now
   * (all active proformas, those without a buyer name are skipped).
   * The totals include VAT.
   */
  async getProformaStats(user: User, { from, to }: DateRangeQueryDto) {
    const companyId = user.companyId ?? -1;
    const active = ProformaStatusEnums.ACTIVE;
    const paidStatus = ProformaStatusEnums.PAID;

    const sums: { paid: string; unpaid: string } | undefined =
      await this.proformaRepository
        .createQueryBuilder('p')
        .select(
          'COALESCE(SUM(p.total) FILTER (WHERE p.status = :paidStatus), 0)',
          'paid',
        )
        .addSelect(
          'COALESCE(SUM(p.total) FILTER (WHERE p.status = :active), 0)',
          'unpaid',
        )
        .where('p.companyId = :companyId', { companyId })
        // the last day is included up to its end
        .andWhere(
          'p.createdAt >= :from AND p.createdAt < CAST(:to AS date) + 1',
          { from, to },
        )
        .setParameters({ active, paidStatus })
        .getRawOne();

    const debtors: { name: string; amount: string }[] =
      await this.proformaRepository
        .createQueryBuilder('p')
        .select('p.customerName', 'name')
        .addSelect('SUM(p.total)', 'amount')
        .where('p.companyId = :companyId', { companyId })
        .andWhere('p.status = :active', { active })
        .andWhere("TRIM(COALESCE(p.customerName, '')) <> ''")
        .groupBy('p.customerName')
        .orderBy('amount', 'DESC')
        .limit(5)
        .getRawMany();

    const paid = Number(sums?.paid ?? 0);
    const unpaid = Number(sums?.unpaid ?? 0);

    return {
      // in cents, so 0.1 + 0.2 is 0.3; returned proformas put the drinks back, so they are not issued
      issued: (Math.round(paid * 100) + Math.round(unpaid * 100)) / 100,
      paid,
      unpaid,
      topDebtors: debtors.map((row) => ({
        name: row.name,
        amount: Number(row.amount),
      })),
    };
  }
}
