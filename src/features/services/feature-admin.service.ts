import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureEnum } from '@/features/feature.enum';
import { FEATURE_REQUIRES } from '@/features/feature.helpers';
import { FeaturesService } from '@/features/services/features.service';
import { User } from '@/users/entities/user.entity';

/** What the super admin does with the features (dh-admin) */
@Injectable()
export class FeatureAdminService {
  constructor(
    @InjectRepository(Feature)
    private readonly featureRepository: Repository<Feature>,
    @InjectRepository(CompanyFeature)
    private readonly companyFeatureRepository: Repository<CompanyFeature>,
    @InjectRepository(FeatureRequest)
    private readonly requestRepository: Repository<FeatureRequest>,
    @InjectRepository(Company)
    private readonly companyRepository: Repository<Company>,
    private readonly featuresService: FeaturesService,
  ) {}

  async findAll() {
    const [features, rows] = await Promise.all([
      this.featureRepository.find({ order: { featureId: 'ASC' } }),
      this.companyFeatureRepository.find({ where: { isEnabled: true } }),
    ]);

    return features.map(({ featureId, code, isActive }) => ({
      featureId,
      code,
      isActive,
      // false: no code asks for it yet, giving it to a company changes nothing
      isImplemented: code in FEATURE_REQUIRES,
      requires: FEATURE_REQUIRES[code] ?? [],
      companiesCount: rows.filter((r) => r.featureId === featureId).length,
    }));
  }

  /** A new feature is off for everyone until it is switched on */
  async create(code: string) {
    const feature = { code: code as FeatureEnum };

    if (await this.featureRepository.findOne({ where: feature })) {
      throw new ConflictException('This feature already exists');
    }

    await this.featureRepository.insert({ ...feature, isActive: false });

    return true;
  }

  async setActive(featureId: number, isActive: boolean) {
    const { affected } = await this.featureRepository.update(
      { featureId },
      { isActive },
    );

    if (!affected) {
      throw new NotFoundException('Feature not found');
    }

    return true;
  }

  /** Every company with what it has of this feature */
  async findCompanies(featureId: number) {
    const feature = await this.featureRepository.findOne({
      where: { featureId },
    });

    if (!feature) {
      throw new NotFoundException('Feature not found');
    }

    const companies = await this.companyRepository.find({
      order: { name: 'ASC' },
    });

    // shortcut: a few queries per company, read them in one go when there are hundreds
    return Promise.all(
      companies.map(async ({ companyId, name }) => {
        const all = await this.findForCompany(companyId);

        return {
          companyId,
          name,
          ...all.find((f) => f.featureId === featureId),
        };
      }),
    );
  }

  /** What the companies asked for and did not get yet, the oldest first */
  async findRequests() {
    const requests = await this.requestRepository.find({
      order: { createdAt: 'ASC' },
    });
    const [features, companies, users] = await Promise.all([
      this.featureRepository.find(),
      this.companyRepository.find(),
      this.companyRepository.manager.find(User, {
        where: { userId: In(requests.map((r) => r.userId)) },
      }),
    ]);

    return requests.flatMap((request) => {
      const company = companies.find((c) => c.companyId === request.companyId);

      // a deleted company has nothing to get
      if (!company) return [];

      return {
        featureRequestId: request.featureRequestId,
        featureId: request.featureId,
        code: features.find((f) => f.featureId === request.featureId)?.code,
        companyId: company.companyId,
        companyName: company.name,
        userEmail:
          users.find((u) => u.userId === request.userId)?.email ?? null,
        createdAt: request.createdAt,
      };
    });
  }

  async findForCompany(companyId: number) {
    const [features, rows, requests, enabled] = await Promise.all([
      this.featureRepository.find({ order: { featureId: 'ASC' } }),
      this.companyFeatureRepository.find({ where: { companyId } }),
      this.requestRepository.find({ where: { companyId } }),
      this.featuresService.findEnabled(companyId),
    ]);

    return features.map(({ featureId, code, isActive }) => ({
      featureId,
      code,
      isActive,
      // true: given, false: switched off (blocks what requires it), null: never touched
      isBought: rows.find((r) => r.featureId === featureId)?.isEnabled ?? null,
      // what the company can really use
      isEnabled: enabled.includes(code),
      isRequested: requests.some((r) => r.featureId === featureId),
      requires: FEATURE_REQUIRES[code] ?? [],
    }));
  }

  async setForCompany(
    companyId: number,
    featureId: number,
    isEnabled: boolean,
  ) {
    const [company, feature] = await Promise.all([
      this.companyRepository.findOne({ where: { companyId } }),
      this.featureRepository.findOne({ where: { featureId } }),
    ]);

    if (!company || !feature) {
      throw new NotFoundException('Company or feature not found');
    }

    await this.companyFeatureRepository.upsert(
      { companyId, featureId, isEnabled },
      ['companyId', 'featureId'],
    );

    // the request is answered
    if (isEnabled) {
      await this.requestRepository.delete({ companyId, featureId });
    }

    return true;
  }
}
