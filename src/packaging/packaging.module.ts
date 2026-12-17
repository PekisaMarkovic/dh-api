import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompaniesModule } from '@/companies/companies.module';
import { PackagingController } from '@/packaging/controllers/packaging.controller';
import { Product } from '@/products/entities/product.entity';
import { PackagingService } from '@/packaging/services/packaging.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product]), CompaniesModule],
  controllers: [PackagingController],
  providers: [PackagingService],
})
export class PackagingModule {}
