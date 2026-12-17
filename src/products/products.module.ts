import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '@/products/entities/product.entity';
import { ProductType } from '@/products/entities/product-type.entity';
import { Variant } from '@/products/entities/variant.entity';
import { VariantType } from '@/products/entities/variant-type.entity';
import { VariantsController } from '@/products/controllers/variants.controller';
import { VariantsService } from '@/products/services/variants.service';
import { ProductsService } from '@/products/services/products.service';
import { ProductsController } from '@/products/controllers/products.controller';
import { CategoriesModule } from '@/categories/categories.module';
import { CompaniesModule } from '@/companies/companies.module';
import { StorageModule } from '@/storage/storage.module';
import { WarehousesModule } from '@/warehouses/warehouses.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, ProductType, Variant, VariantType]),
    WarehousesModule,
    CompaniesModule,
    StorageModule,
    CategoriesModule,
  ],
  controllers: [ProductsController, VariantsController],
  providers: [ProductsService, VariantsService],
  exports: [ProductsService],
})
export class ProductsModule {}
