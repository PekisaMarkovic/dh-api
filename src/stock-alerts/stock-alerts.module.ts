import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '@/products/entities/product.entity';
import { Company } from '@/companies/entities/company.entity';
import { StockAlertsService } from '@/stock-alerts/services/stock-alerts.service';
import { StockAlertsController } from '@/stock-alerts/controllers/stock-alerts.controller';
import { CompaniesModule } from '@/companies/companies.module';
import { MailerModule } from '@/mailer/mailer.module';
import { NotificationsModule } from '@/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, Company]),
    CompaniesModule,
    MailerModule,
    NotificationsModule,
  ],
  controllers: [StockAlertsController],
  providers: [StockAlertsService],
  exports: [StockAlertsService],
})
export class StockAlertsModule {}
