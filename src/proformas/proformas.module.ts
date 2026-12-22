import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaItem } from '@/proformas/entities/proforma-item.entity';
import { ProformaPayment } from '@/proformas/entities/proforma-payment.entity';
import { ProformaPaymentsService } from '@/proformas/services/proforma-payments.service';
import { ProformaPaymentsController } from '@/proformas/controllers/proforma-payments.controller';
import { ProformasService } from '@/proformas/services/proformas.service';
import { ProformasController } from '@/proformas/controllers/proformas.controller';
import { WarehousesModule } from '@/warehouses/warehouses.module';
import { PdfModule } from '@/pdf/pdf.module';
import { CompaniesModule } from '@/companies/companies.module';
import { CustomersModule } from '@/customers/customers.module';
import { NotificationsModule } from '@/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Proforma, ProformaItem, ProformaPayment]),
    WarehousesModule,
    CompaniesModule,
    CustomersModule,
    PdfModule,
    NotificationsModule,
  ],
  controllers: [ProformasController, ProformaPaymentsController],
  providers: [ProformasService, ProformaPaymentsService],
})
export class ProformasModule {}
