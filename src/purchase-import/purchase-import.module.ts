import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '@/products/entities/product.entity';
import { CompaniesModule } from '@/companies/companies.module';
import { PurchaseImport } from '@/purchase-import/entities/purchase-import.entity';
import { PurchaseImportItem } from '@/purchase-import/entities/purchase-import-item.entity';
import { WarehousesModule } from '@/warehouses/warehouses.module';
import { PurchaseImportController } from '@/purchase-import/controllers/purchase-import.controller';
import { PurchaseImportService } from '@/purchase-import/services/purchase-import.service';
import { AiModule } from '@/ai/ai.module';
import { StorageModule } from '@/storage/storage.module';
import { NotificationsModule } from '@/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, PurchaseImport, PurchaseImportItem]),
    WarehousesModule,
    CompaniesModule,
    AiModule,
    NotificationsModule,
    StorageModule,
  ],
  controllers: [PurchaseImportController],
  providers: [PurchaseImportService],
})
export class PurchaseImportModule {}
