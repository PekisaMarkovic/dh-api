import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompaniesModule } from '@/companies/companies.module';
import { PackagingController } from '@/packaging/controllers/packaging.controller';
import { Drink } from '@/drinks/entities/drink.entity';
import { PackagingService } from '@/packaging/services/packaging.service';

@Module({
  imports: [TypeOrmModule.forFeature([Drink]), CompaniesModule],
  controllers: [PackagingController],
  providers: [PackagingService],
})
export class PackagingModule {}
