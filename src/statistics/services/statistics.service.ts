import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { User } from '@/users/entities/user.entity';
import { DateRangeQueryDto } from '@/statistics/dto/statistics.dto';
import { StockAlertsService } from '@/stock-alerts/services/stock-alerts.service';

// issued = what was not returned (active + paid)
const ISSUED = `p.status IN ('${ProformaStatusEnums.ACTIVE}', '${ProformaStatusEnums.PAID}')`;

/** A day for a period up to 2 months, a week up to a year, else a month: about 30 - 60 points */
export const trendStep = (from: string, to: string) => {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;

  return days <= 62 ? 'day' : days <= 366 ? 'week' : 'month';
};

/**
 * Read only numbers for following the business (charts, KPIs), nothing is changed here
 */
@Injectable()
export class StatisticsService {
  constructor(
    @InjectRepository(Proforma)
    private readonly proformaRepository: Repository<Proforma>,
    private readonly stockAlertsService: StockAlertsService,
  ) {}

  /**
   * What was issued, paid and is still to be paid (active) in the proformas made
   * between the two days, and the 5 customers (from the customers table) that owe
   * the most now: all their active proformas, a buyer typed by hand is skipped.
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

    const debtors: { customerId: number; name: string; amount: string }[] =
      await this.proformaRepository
        .createQueryBuilder('p')
        // the name as it is now, a deleted customer is left out
        .innerJoin('p.customer', 'c')
        .select('c.customerId', 'customerId')
        .addSelect('c.name', 'name')
        .addSelect('SUM(p.total)', 'amount')
        .where('p.companyId = :companyId', { companyId })
        .andWhere('p.status = :active', { active })
        .groupBy('c.customerId')
        .addGroupBy('c.name')
        .orderBy('amount', 'DESC')
        .limit(5)
        .getRawMany();

    const paid = Number(sums?.paid ?? 0);
    const unpaid = Number(sums?.unpaid ?? 0);

    return {
      // in cents, so 0.1 + 0.2 is 0.3; returned proformas put the products back, so they are not issued
      issued: (Math.round(paid * 100) + Math.round(unpaid * 100)) / 100,
      paid,
      unpaid,
      topDebtors: debtors.map((row) => ({
        customerId: Number(row.customerId),
        name: row.name,
        amount: Number(row.amount),
      })),
    };
  }

  /**
   * Issued and paid per day (week, month) between the two days, also the days without
   * a proforma (0), and what was issued in the same number of days just before,
   * so the period can be compared. By the day the proforma was made, with VAT.
   */
  async getSalesTrend(user: User, { from, to }: DateRangeQueryDto) {
    const companyId = user.companyId ?? -1;
    const step = trendStep(from, to);

    const rows: { date: string; issued: string; paid: string }[] =
      await this.proformaRepository.query(
        `SELECT to_char(s.d, 'YYYY-MM-DD') AS "date",
                COALESCE(SUM(p.total) FILTER (WHERE ${ISSUED}), 0) AS "issued",
                COALESCE(SUM(p.total) FILTER (WHERE p.status = '${ProformaStatusEnums.PAID}'), 0) AS "paid"
           FROM generate_series(date_trunc($3, $1::date), $2::date, ('1 ' || $3)::interval) AS s(d)
           LEFT JOIN proformas p
             ON p.company_id = $4
            AND p.deleted_at IS NULL
            AND p.created_at >= GREATEST(s.d, $1::date)
            AND p.created_at < LEAST(s.d + ('1 ' || $3)::interval, $2::date + 1)
          GROUP BY s.d
          ORDER BY s.d`,
        [from, to, step, companyId],
      );

    // the same number of days, ending the day before "from"
    const [previous]: { issued: string }[] =
      await this.proformaRepository.query(
        `SELECT COALESCE(SUM(p.total), 0) AS "issued"
           FROM proformas p
          WHERE p.company_id = $3
            AND p.deleted_at IS NULL
            AND ${ISSUED}
            AND p.created_at >= $1::date - ($2::date - $1::date + 1)
            AND p.created_at < $1::date`,
        [from, to, companyId],
      );

    const points = rows.map((row) => ({
      date: row.date,
      issued: Number(row.issued),
      paid: Number(row.paid),
    }));

    return {
      step,
      points,
      issued:
        points.reduce((sum, point) => sum + Math.round(point.issued * 100), 0) /
        100,
      previousIssued: Number(previous?.issued ?? 0),
    };
  }

  /**
   * The 10 products that brought the most money between the two days (proformas that
   * were not returned), with the quantity. A deleted product keeps the name from the proforma.
   */
  async getTopProducts(user: User, { from, to }: DateRangeQueryDto) {
    const rows: { name: string; quantity: string; amount: string }[] =
      await this.proformaRepository.query(
        `SELECT MAX(i.name) AS "name",
                SUM(i.quantity) AS "quantity",
                SUM(i.line_total) AS "amount"
           FROM proforma_items i
           JOIN proformas p ON p.proforma_id = i.proforma_id
          WHERE p.company_id = $3
            AND p.deleted_at IS NULL
            AND ${ISSUED}
            AND p.created_at >= $1::date
            AND p.created_at < $2::date + 1
          GROUP BY COALESCE(i.product_id::text, i.name)
          ORDER BY "amount" DESC, "name"
          LIMIT 10`,
        [from, to, user.companyId ?? -1],
      );

    return rows.map((row) => ({
      name: row.name,
      quantity: Number(row.quantity),
      amount: Number(row.amount),
    }));
  }

  /**
   * The products that are low right now, the same as in the daily email
   */
  getLowStock(user: User) {
    return this.stockAlertsService.findLowStock(user.companyId ?? -1);
  }
}
