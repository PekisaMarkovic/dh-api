import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureEnum } from '@/features/feature.enum';
import { resolveFeatures } from '@/features/feature.helpers';

@Injectable()
export class FeaturesService {
  constructor(
    @InjectRepository(Feature)
    private readonly featureRepository: Repository<Feature>,
    @InjectRepository(CompanyFeature)
    private readonly companyFeatureRepository: Repository<CompanyFeature>,
  ) {}

  /**
   * What the company can use now, with everything that is required by what it bought.
   * Read from the database every time, so a change works at once.
   */
  async findEnabled(companyId?: number | null): Promise<FeatureEnum[]> {
    if (!companyId) return [];

    const [features, rows] = await Promise.all([
      this.featureRepository.find(),
      this.companyFeatureRepository.find({ where: { companyId } }),
    ]);
    const isEnabledById = new Map(
      rows.map((row) => [row.featureId, row.isEnabled]),
    );
    const bought = features.filter((f) => isEnabledById.get(f.featureId));
    // switched off for everyone, or for this company
    const off = features.filter(
      (f) => !f.isActive || isEnabledById.get(f.featureId) === false,
    );

    return resolveFeatures(
      bought.map((f) => f.code),
      off.map((f) => f.code),
    );
  }

  /** True when the company has all of them */
  async has(companyId: number | null | undefined, ...required: FeatureEnum[]) {
    const enabled = await this.findEnabled(companyId);

    return required.every((feature) => enabled.includes(feature));
  }

  async enableAll(companyId: number) {
    const features = await this.featureRepository.find();

    await this.companyFeatureRepository.upsert(
      features.map(({ featureId }) => ({
        companyId,
        featureId,
        isEnabled: true,
      })),
      ['companyId', 'featureId'],
    );
  }
}
