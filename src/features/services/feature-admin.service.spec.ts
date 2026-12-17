import { Repository } from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { CompanyFeature } from '@/features/entities/company-feature.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureAdminService } from '@/features/services/feature-admin.service';
import { FeaturesService } from '@/features/services/features.service';

describe('FeatureAdminService', () => {
  const requests = { find: jest.fn(), delete: jest.fn() };
  const rows = { upsert: jest.fn() };
  const service = new FeatureAdminService(
    {
      find: jest.fn().mockResolvedValue([{ featureId: 2, code: 'website' }]),
      findOne: jest.fn().mockResolvedValue({ featureId: 2 }),
    } as unknown as Repository<Feature>,
    rows as unknown as Repository<CompanyFeature>,
    requests as unknown as Repository<FeatureRequest>,
    {
      find: jest.fn().mockResolvedValue([{ companyId: 1, name: 'Bar' }]),
      findOne: jest.fn().mockResolvedValue({ companyId: 1 }),
      manager: { find: jest.fn().mockResolvedValue([]) },
    } as unknown as Repository<Company>,
    {} as FeaturesService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('should leave out the requests of a deleted company', async () => {
    requests.find.mockResolvedValue([
      { featureId: 2, companyId: 1, userId: 5 },
      { featureId: 2, companyId: 9, userId: 5 },
    ]);

    await expect(service.findRequests()).resolves.toEqual([
      expect.objectContaining({ companyName: 'Bar', code: 'website' }),
    ]);
  });

  it('should answer the request only when the feature is given', async () => {
    await service.setForCompany(1, 2, false);
    expect(requests.delete).not.toHaveBeenCalled();

    await service.setForCompany(1, 2, true);
    expect(requests.delete).toHaveBeenCalledWith({
      companyId: 1,
      featureId: 2,
    });
  });
});
