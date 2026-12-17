import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { Product } from '@/products/entities/product.entity';
import { CompaniesService } from '@/companies/services/companies.service';
import { MailerService } from '@/mailer/services/mailer.service';
import { StockDigestItem } from '@/mailer/dto';
import { FeaturesService } from '@/features/services/features.service';
import { FeatureEnum } from '@/features/feature.enum';
import { getStockLevel } from '@/stock-alerts/stock.helpers';
import { NotificationType } from '@/notifications/entities/notification.entity';
import { NotificationsService } from '@/notifications/services/notifications.service';

export type StockDigestResult = {
  critical: number;
  warning: number;
  recipients: number;
};

/**
 * Every day at 8:00 (Belgrade time) every employee gets one email with
 * everything that is low right now: what has to be bought again (red) and what only
 * has a warning (orange). Nothing is sent when nothing is low.
 */
@Injectable()
export class StockAlertsService {
  private readonly logger = new Logger(StockAlertsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Company)
    private readonly companyRepository: Repository<Company>,
    private readonly companiesService: CompaniesService,
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    private readonly featuresService: FeaturesService,
  ) {}

  @Cron('0 8 * * *', {
    name: 'stock-digest',
    timeZone: 'Europe/Belgrade',
  })
  async handleSchedule() {
    if (!this.isScheduleEnabled()) {
      return;
    }

    this.logger.log('Stock digest started');
    await this.sendDigestToAllCompanies();
  }

  /**
   * Runs on the server of production only. Locally it would send real emails
   * to the people in the database.
   */
  private isScheduleEnabled() {
    return (
      this.configService.get<string>('ENVIROMENT')?.trim().toLowerCase() ===
      'production'
    );
  }

  async sendDigestToAllCompanies() {
    const companies = await this.companyRepository.find();

    for (const company of companies) {
      try {
        const { companyId } = company;

        if (
          !(await this.featuresService.has(companyId, FeatureEnum.PRODUCTS))
        ) {
          continue;
        }

        await this.sendDigest(companyId);
      } catch (error) {
        // one company must not stop the others
        this.logger.error(
          `Could not send the stock digest of company ${company.companyId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  /**
   * Sends the overview of one company to all its employees.
   * No email when nothing is low.
   */
  async sendDigest(companyId: number): Promise<StockDigestResult> {
    const { critical, warning } = await this.findLowStock(companyId);

    if (!critical.length && !warning.length) {
      return { critical: 0, warning: 0, recipients: 0 };
    }

    // the same overview in the bell of the dashboard, with the emptiest products by name
    await this.notificationsService.notifyCompany({
      companyId,
      type: NotificationType.STOCK_LOW,
      data: {
        critical: critical.length,
        warning: warning.length,
        names: [...critical, ...warning].slice(0, 3).map((item) => item.name),
      },
    });

    const users = await this.companiesService.findUsers(companyId);
    const recipients = users
      .filter((user) => !!user.email)
      .map((user) => ({
        address: user.email,
        name: `${user.firstName} ${user.lastName}`.trim(),
        language: user.language,
      }));

    const sent = recipients.length
      ? await this.mailerService.sendStockDigestMail({
          recipients,
          critical,
          warning,
        })
      : 0;

    return {
      critical: critical.length,
      warning: warning.length,
      recipients: sent,
    };
  }

  /**
   * The products of the company that are low right now, the emptiest first:
   * critical (has to be bought again, red) and warning (orange)
   */
  async findLowStock(companyId: number) {
    const products = await this.productRepository.find({
      where: { companyId },
      relations: ['warehouse'],
      order: { name: 'ASC' },
    });

    const critical: StockDigestItem[] = [];
    const warning: StockDigestItem[] = [];

    for (const product of products) {
      const level = getStockLevel(product);

      if (level === 'ok') continue;

      const item: StockDigestItem = {
        name: product.name,
        code: product.code ?? '',
        warehouseName: product.warehouse?.name ?? '',
        quantity: product.quantity,
        threshold:
          level === 'critical'
            ? product.criticalQuantity
            : product.warningQuantity,
      };

      (level === 'critical' ? critical : warning).push(item);
    }

    // the emptiest first, that is what has to be bought first
    const emptiestFirst = (a: StockDigestItem, b: StockDigestItem) =>
      a.quantity - b.quantity || a.name.localeCompare(b.name);

    critical.sort(emptiestFirst);
    warning.sort(emptiestFirst);

    return { critical, warning };
  }
}
