import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { StatisticsService } from '@/statistics/services/statistics.service';
import { User } from '@/users/entities/user.entity';

describe('StatisticsService', () => {
  let service: StatisticsService;
  let qb: Record<string, jest.Mock>;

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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatisticsService,
        {
          provide: getRepositoryToken(Proforma),
          useValue: { createQueryBuilder: jest.fn(() => qb) },
        },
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
});
