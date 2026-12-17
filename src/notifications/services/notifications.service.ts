import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Repository } from 'typeorm';
import {
  Notification,
  NotificationType,
} from '@/notifications/entities/notification.entity';
import { Product } from '@/products/entities/product.entity';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { FeaturesService } from '@/features/services/features.service';
import { FeatureEnum } from '@/features/feature.enum';
import { getStockLevel, StockLevel } from '@/stock-alerts/stock.helpers';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { User } from '@/users/entities/user.entity';
import { UsersService } from '@/users/services/users.service';

/** An active proforma that is not paid this many days after it was made is reported (once) */
export const UNPAID_AFTER_DAYS = 7;
/** Older notifications are deleted */
const KEEP_DAYS = 30;
/** How many the bell shows */
const LIST_SIZE = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

const SEVERITY: Record<StockLevel, number> = { ok: 0, warning: 1, critical: 2 };

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(Proforma)
    private readonly proformaRepository: Repository<Proforma>,
    private readonly usersService: UsersService,
    private readonly featuresService: FeaturesService,
  ) {}

  /**
   * One row for every employee of the company (but the one who did it).
   * Never throws: a notification is not worth failing the order or the cron.
   */
  async notifyCompany(input: {
    companyId: number;
    type: NotificationType;
    entityId?: number | null;
    data?: Record<string, unknown>;
    exceptUserId?: number;
    // only this user of the company
    onlyUserId?: number;
  }) {
    const {
      companyId,
      type,
      entityId = null,
      data = {},
      exceptUserId,
      onlyUserId,
    } = input;

    try {
      const users = await this.usersService.getUsersByCompany(companyId);
      const rows = users
        .filter((user) => user.userId !== exceptUserId)
        .filter((user) => !onlyUserId || user.userId === onlyUserId)
        .map((user) =>
          this.notificationRepository.create({
            userId: user.userId,
            companyId,
            type,
            entityId,
            data,
          }),
        );

      if (rows.length) {
        await this.notificationRepository.save(rows);
      }
    } catch (error) {
      this.logger.error(
        `Could not save the notification ${type} of company ${companyId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Reports every product whose stock got worse (ok -> warning, ok/warning -> critical) with this change.
   * `product` is the state before the change.
   */
  async notifyStockDrops(
    companyId: number,
    changes: { product: Product; quantityAfter: number }[],
  ) {
    for (const { product, quantityAfter } of changes) {
      const before = getStockLevel(product);
      const after = getStockLevel({ ...product, quantity: quantityAfter });

      if (SEVERITY[after] <= SEVERITY[before]) continue;

      await this.notifyCompany({
        companyId,
        type:
          after === 'critical'
            ? NotificationType.STOCK_CRITICAL
            : NotificationType.STOCK_WARNING,
        entityId: product.productId,
        data: { name: product.name, quantity: quantityAfter },
      });
    }
  }

  /** The newest notifications of the user and how many are not read */
  async findMine(user: User) {
    const [items, unreadCount] = await Promise.all([
      this.notificationRepository.find({
        where: { userId: user.userId },
        order: { createdAt: 'DESC', notificationId: 'DESC' },
        take: LIST_SIZE,
      }),
      this.notificationRepository.count({
        where: { userId: user.userId, readAt: IsNull() },
      }),
    ]);

    return { items, unreadCount };
  }

  async markRead(notificationId: number, user: User) {
    const result = await this.notificationRepository.update(
      { notificationId, userId: user.userId, readAt: IsNull() },
      { readAt: new Date() },
    );

    if (!result.affected) {
      const exists = await this.notificationRepository.exists({
        where: { notificationId, userId: user.userId },
      });

      if (!exists) {
        throw new NotFoundException('Notification not found');
      }
    }
  }

  async markAllRead(user: User) {
    await this.notificationRepository.update(
      { userId: user.userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }

  /** Every morning: the active proformas older than UNPAID_AFTER_DAYS, each one only once. Old notifications are deleted. */
  @Cron('0 9 * * *', {
    name: 'unpaid-proforma-notifications',
    timeZone: 'Europe/Belgrade',
  })
  async checkUnpaidProformas() {
    try {
      const proformas = await this.proformaRepository
        .createQueryBuilder('proforma')
        .where('proforma.status = :status', {
          status: ProformaStatusEnums.ACTIVE,
        })
        .andWhere('proforma.created_at < :before', {
          before: new Date(Date.now() - UNPAID_AFTER_DAYS * DAY_MS),
        })
        .andWhere(
          `NOT EXISTS (SELECT 1 FROM notifications n WHERE n.type = :type AND n.entity_id = proforma.proforma_id)`,
          { type: NotificationType.PROFORMA_UNPAID },
        )
        .getMany();

      for (const proforma of proformas) {
        const { companyId } = proforma;

        if (
          !(await this.featuresService.has(companyId, FeatureEnum.PROFORMAS))
        ) {
          continue;
        }

        await this.notifyCompany({
          companyId: proforma.companyId,
          type: NotificationType.PROFORMA_UNPAID,
          entityId: proforma.proformaId,
          data: {
            customerName: proforma.customerName,
            total: proforma.total,
            createdAt: proforma.createdAt,
            days: UNPAID_AFTER_DAYS,
          },
        });
      }

      await this.notificationRepository.delete({
        createdAt: LessThan(new Date(Date.now() - KEEP_DAYS * DAY_MS)),
      });
    } catch (error) {
      this.logger.error(
        `Unpaid proforma notifications failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
