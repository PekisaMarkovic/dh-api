import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureEnum } from '@/features/feature.enum';
import {
  FEATURE_REQUIRES,
  NOT_OFFERED,
  resolveFeatures,
} from '@/features/feature.helpers';
import { FeaturesService } from '@/features/services/features.service';
import { MailerService } from '@/mailer/services/mailer.service';
import { User } from '@/users/entities/user.entity';

/** What can be bought, and asking for it */
@Injectable()
export class FeatureRequestsService {
  constructor(
    @InjectRepository(Feature)
    private readonly featureRepository: Repository<Feature>,
    @InjectRepository(FeatureRequest)
    private readonly requestRepository: Repository<FeatureRequest>,
    @InjectRepository(Company)
    private readonly companyRepository: Repository<Company>,
    private readonly featuresService: FeaturesService,
    private readonly mailerService: MailerService,
  ) {}

  /** Every feature that is offered, with what the company of the user has and asked for */
  async findCatalog(user: User) {
    const [features, enabled, requests] = await Promise.all([
      this.featureRepository.find({ order: { featureId: 'ASC' } }),
      this.featuresService.findEnabled(user.companyId),
      this.requestRepository.find({
        where: { companyId: user.companyId ?? -1 },
      }),
    ]);
    const off = features.filter((f) => !f.isActive).map((f) => f.code);
    const requested = new Set(requests.map((r) => r.featureId));

    return (
      features
        // a switched off feature (or one that requires it) is not offered
        .filter(({ code }) => resolveFeatures([code], off).length > 0)
        .filter(({ code }) => !NOT_OFFERED.includes(code))
        .map(({ featureId, code }) => ({
          code,
          isEnabled: enabled.includes(code),
          isRequested: requested.has(featureId),
          requires: FEATURE_REQUIRES[code],
        }))
    );
  }

  /** Saves the request and tells the owner of the app. Asking again does nothing */
  async request(code: FeatureEnum, user: User) {
    const offered = (await this.findCatalog(user)).find((f) => f.code === code);

    if (!user.companyId || !offered || offered.isEnabled) {
      throw new BadRequestException('This feature can not be requested.');
    }

    if (offered.isRequested) return;

    const { featureId } = await this.featureRepository.findOneByOrFail({
      code,
    });
    await this.requestRepository.upsert(
      { companyId: user.companyId, featureId, userId: user.userId },
      ['companyId', 'featureId'],
    );

    const company = await this.companyRepository.findOneByOrFail({
      companyId: user.companyId,
    });
    await this.mailerService.sendFeatureRequestMail({
      companyId: company.companyId,
      companyName: company.name,
      feature: code,
      userEmail: user.email,
    });
  }
}
