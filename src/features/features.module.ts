import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FeaturesController } from '@/features/controllers/features.controller';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeaturesService } from '@/features/services/features.service';

// global: the guards and the cron jobs of many modules ask it
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Feature, CompanyFeature])],
  controllers: [FeaturesController],
  providers: [FeaturesService],
  exports: [FeaturesService],
})
export class FeaturesModule {}
