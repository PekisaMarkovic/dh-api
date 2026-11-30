import { Test, TestingModule } from '@nestjs/testing';
import { rolesOf } from '@/common/testing/controller.helpers';
import { StatisticsController } from '@/statistics/controllers/statistics.controller';
import { StatisticsService } from '@/statistics/services/statistics.service';
import { User } from '@/users/entities/user.entity';

describe('StatisticsController', () => {
  let controller: StatisticsController;
  let service: { getProformaStats: jest.Mock };

  const user = { userId: 7, companyId: 1 } as User;

  beforeEach(async () => {
    service = { getProformaStats: jest.fn() };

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

  it('should let every logged in user see the stats', () => {
    expect(
      rolesOf(StatisticsController.prototype.getProformaStats),
    ).toBeUndefined();
  });
});
