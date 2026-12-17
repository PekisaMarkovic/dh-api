import { Repository } from 'typeorm';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureEnum } from '@/features/feature.enum';
import { FeaturesService } from '@/features/services/features.service';

describe('FeaturesService', () => {
  const features = [
    { featureId: 1, code: FeatureEnum.WEBSITE, isActive: true },
    { featureId: 2, code: FeatureEnum.ORDERS, isActive: true },
    { featureId: 3, code: FeatureEnum.CATEGORIES, isActive: true },
  ];
  const rows = { find: jest.fn() };
  const service = new FeaturesService(
    {
      find: jest.fn().mockResolvedValue(features),
    } as unknown as Repository<Feature>,
    rows as unknown as Repository<CompanyFeature>,
  );

  it('should switch off what requires a feature the company has switched off', async () => {
    rows.find.mockResolvedValue([
      { featureId: 1, isEnabled: false },
      { featureId: 2, isEnabled: true },
      { featureId: 3, isEnabled: true },
    ]);

    await expect(service.findEnabled(4)).resolves.toEqual(['categories']);
  });

  it('should give a user without a company nothing', async () => {
    await expect(service.findEnabled(null)).resolves.toEqual([]);
  });
});
