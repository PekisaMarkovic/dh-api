import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminFeaturesController } from '@/features/controllers/admin-features.controller';
import { FeatureAdminService } from '@/features/services/feature-admin.service';
import { FeaturesController } from '@/features/controllers/features.controller';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';
import { FeatureRequestsService } from '@/features/services/feature-requests.service';
import { Company } from '@/companies/entities/company.entity';
import { MailerModule } from '@/mailer/mailer.module';
import { FeaturesService } from '@/features/services/features.service';

// global: the guards and the cron jobs of many modules ask it
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Feature,
      CompanyFeature,
      FeatureRequest,
      Company,
    ]),
    MailerModule,
  ],
  controllers: [FeaturesController, AdminFeaturesController],
  providers: [FeaturesService, FeatureRequestsService, FeatureAdminService],
  exports: [FeaturesService],
})
export class FeaturesModule {}
