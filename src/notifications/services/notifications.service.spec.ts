import { Test, TestingModule } from '@nestjs/testing';
import { FeaturesService } from '@/features/services/features.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Product } from '@/products/entities/product.entity';
import {
  Notification,
  NotificationType,
} from '@/notifications/entities/notification.entity';
import { NotificationsService } from '@/notifications/services/notifications.service';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { UsersService } from '@/users/services/users.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let notificationRepository: { create: jest.Mock; save: jest.Mock };
  let usersService: { getUsersByCompany: jest.Mock };

  beforeEach(async () => {
    notificationRepository = {
      create: jest.fn((row) => row),
      save: jest.fn().mockResolvedValue(undefined),
    };
    usersService = {
      getUsersByCompany: jest
        .fn()
        .mockResolvedValue([{ userId: 1 }, { userId: 2 }]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: FeaturesService,
          useValue: { has: jest.fn().mockResolvedValue(true) },
        },
        NotificationsService,
        {
          provide: getRepositoryToken(Notification),
          useValue: notificationRepository,
        },
        { provide: getRepositoryToken(Proforma), useValue: {} },
        { provide: UsersService, useValue: usersService },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  it('should give every employee but the one who did it a row', async () => {
    await service.notifyCompany({
      companyId: 4,
      type: NotificationType.ORDER_CANCELLED,
      entityId: 7,
      exceptUserId: 1,
    });

    expect(notificationRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 2, companyId: 4, entityId: 7 }),
    ]);
  });

  it('should never throw, a notification is not worth failing an order', async () => {
    notificationRepository.save.mockRejectedValue(new Error('db'));

    await expect(
      service.notifyCompany({ companyId: 4, type: NotificationType.ORDER_NEW }),
    ).resolves.toBeUndefined();
  });

  it('should report only the products that got worse', async () => {
    const product = (productId: number, quantity: number) =>
      ({
        productId,
        name: `D${productId}`,
        quantity,
        warningQuantity: 10,
        criticalQuantity: 5,
      }) as Product;

    await service.notifyStockDrops(4, [
      { product: product(1, 12), quantityAfter: 8 }, // ok -> warning
      { product: product(2, 8), quantityAfter: 3 }, // warning -> critical
      { product: product(3, 8), quantityAfter: 7 }, // stays warning
      { product: product(4, 3), quantityAfter: 20 }, // better
    ]);

    const rows = notificationRepository.save.mock.calls.map(
      ([saved]) => saved[0],
    );
    expect(rows.map(({ type, entityId }) => ({ type, entityId }))).toEqual([
      { type: NotificationType.STOCK_WARNING, entityId: 1 },
      { type: NotificationType.STOCK_CRITICAL, entityId: 2 },
    ]);
  });
});
