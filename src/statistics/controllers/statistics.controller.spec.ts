import { Test, TestingModule } from '@nestjs/testing';
import { rolesOf } from '@/common/testing/controller.helpers';
import { StatisticsController } from '@/statistics/controllers/statistics.controller';
import { StatisticsService } from '@/statistics/services/statistics.service';
import { User } from '@/users/entities/user.entity';

describe('StatisticsController', () => {
  let controller: StatisticsController;
  let service: Record<
    'getProformaStats' | 'getSalesTrend' | 'getTopProducts' | 'getLowStock',
    jest.Mock
  >;

  const user = { userId: 7, companyId: 1 } as User;

  beforeEach(async () => {
    service = {
      getProformaStats: jest.fn(),
      getSalesTrend: jest.fn(),
      getTopProducts: jest.fn(),
      getLowStock: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [StatisticsController],
      providers: [{ provide: StatisticsService, useValue: service }],
    }).compile();

    controller = module.get(StatisticsController);
  });

  it('should return the stats of the proformas', async () => {
    const query = { from: '2026-10-01', to: '2026-10-31' };

    await controller.getProformaStats(user, query);

    expect(service.getProformaStats).toHaveBeenCalledWith(user, query);
  });

  it.each(['getSalesTrend', 'getTopProducts'] as const)(
    '%s should pass the user and the days',
    async (method) => {
      const query = { from: '2026-10-01', to: '2026-10-31' };

      await controller[method](user, query);

      expect(service[method]).toHaveBeenCalledWith(user, query);
    },
  );

  it('should return the low products of the user', async () => {
    await controller.getLowStock(user);

    expect(service.getLowStock).toHaveBeenCalledWith(user);
  });

  it.each([
    'getProformaStats',
    'getSalesTrend',
    'getTopProducts',
    'getLowStock',
  ] as const)('should let every logged in user call %s', (method) => {
    expect(rolesOf(StatisticsController.prototype[method])).toBeUndefined();
  });
});
