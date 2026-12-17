import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import {
  StatisticsService,
  trendStep,
} from '@/statistics/services/statistics.service';
import { StockAlertsService } from '@/stock-alerts/services/stock-alerts.service';
import { User } from '@/users/entities/user.entity';

describe('StatisticsService', () => {
  let service: StatisticsService;
  let qb: Record<string, jest.Mock>;
  let query: jest.Mock;
  let stockAlertsService: { findLowStock: jest.Mock };

  const user = { userId: 7, companyId: 1, roles: [] } as unknown as User;

  beforeEach(async () => {
    qb = {
      getRawOne: jest.fn().mockResolvedValue(undefined),
      getRawMany: jest.fn().mockResolvedValue([]),
    };
    for (const method of [
      'select',
      'addSelect',
      'where',
      'andWhere',
      'setParameters',
      'groupBy',
      'addGroupBy',
      'innerJoin',
      'orderBy',
      'limit',
    ]) {
      qb[method] = jest.fn(() => qb);
    }

    query = jest.fn().mockResolvedValue([]);
    stockAlertsService = { findLowStock: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatisticsService,
        {
          provide: getRepositoryToken(Proforma),
          useValue: { createQueryBuilder: jest.fn(() => qb), query },
        },
        { provide: StockAlertsService, useValue: stockAlertsService },
      ],
    }).compile();

    service = module.get(StatisticsService);
  });

  describe('getProformaStats', () => {
    const range = { from: '2026-10-01', to: '2026-10-31' };

    it('should add paid and unpaid into issued and turn the sums into numbers', async () => {
      // Postgres returns sums as strings
      qb.getRawOne.mockResolvedValue({ paid: '0.10', unpaid: '0.20' });
      qb.getRawMany.mockResolvedValue([
        { customerId: 9, name: 'ZURKA', amount: '150.50' },
      ]);

      const result = await service.getProformaStats(user, range);

      expect(result).toEqual({
        issued: 0.3,
        paid: 0.1,
        unpaid: 0.2,
        topDebtors: [{ customerId: 9, name: 'ZURKA', amount: 150.5 }],
      });
    });

    it('should count only the proformas of the company of the user, made in the days', async () => {
      await service.getProformaStats(user, range);

      expect(qb.where).toHaveBeenCalledWith('p.companyId = :companyId', {
        companyId: 1,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('p.createdAt'),
        range,
      );
    });

    it('should take only the customers from the table as the top 5 debtors', async () => {
      await service.getProformaStats(user, range);

      expect(qb.innerJoin).toHaveBeenCalledWith('p.customer', 'c');
      expect(qb.limit).toHaveBeenCalledWith(5);
    });

    it('should return zeros when there are no proformas', async () => {
      const result = await service.getProformaStats(user, range);

      expect(result).toEqual({ issued: 0, paid: 0, unpaid: 0, topDebtors: [] });
    });
  });

  describe('trendStep', () => {
    it.each([
      ['2026-11-01', '2026-11-30', 'day'],
      ['2026-10-01', '2026-12-01', 'day'],
      ['2026-01-01', '2026-12-31', 'week'],
      ['2025-01-01', '2026-12-31', 'month'],
    ])('%s - %s should be counted by %s', (from, to, step) => {
      expect(trendStep(from, to)).toBe(step);
    });
  });

  describe('getSalesTrend', () => {
    const range = { from: '2026-11-01', to: '2026-11-30' };

    it('should return the points as numbers, their sum and the period before', async () => {
      // Postgres returns sums as strings
      query
        .mockResolvedValueOnce([
          { date: '2026-11-01', issued: '0.10', paid: '0' },
          { date: '2026-11-02', issued: '0.20', paid: '0.20' },
        ])
        .mockResolvedValueOnce([{ issued: '50.00' }]);

      const result = await service.getSalesTrend(user, range);

      expect(result).toEqual({
        step: 'day',
        points: [
          { date: '2026-11-01', issued: 0.1, paid: 0 },
          { date: '2026-11-02', issued: 0.2, paid: 0.2 },
        ],
        issued: 0.3,
        previousIssued: 50,
      });
    });

    it('should ask only for the company of the user, by the step of the period', async () => {
      await service.getSalesTrend(user, range);

      expect(query).toHaveBeenCalledWith(expect.any(String), [
        '2026-11-01',
        '2026-11-30',
        'day',
        1,
      ]);
      expect(query).toHaveBeenCalledWith(expect.any(String), [
        '2026-11-01',
        '2026-11-30',
        1,
      ]);
    });
  });

  describe('getTopProducts', () => {
    it('should return the 10 products of the company with numbers', async () => {
      query.mockResolvedValue([
        { name: 'TUBORG 0.33L', quantity: '50', amount: '125.50' },
      ]);

      const result = await service.getTopProducts(user, {
        from: '2026-11-01',
        to: '2026-11-30',
      });

      expect(result).toEqual([
        { name: 'TUBORG 0.33L', quantity: 50, amount: 125.5 },
      ]);
      expect(query).toHaveBeenCalledWith(expect.stringContaining('LIMIT 10'), [
        '2026-11-01',
        '2026-11-30',
        1,
      ]);
    });
  });

  describe('getLowStock', () => {
    it('should return the low products of the company of the user', async () => {
      const low = { critical: [], warning: [] };
      stockAlertsService.findLowStock.mockResolvedValue(low);

      await expect(service.getLowStock(user)).resolves.toBe(low);
      expect(stockAlertsService.findLowStock).toHaveBeenCalledWith(1);
    });
  });
});
