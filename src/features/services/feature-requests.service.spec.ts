import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { FeatureRequest } from '@/features/entities/feature-request.entity';
import { Feature } from '@/features/entities/feature.entity';
import { FeatureEnum } from '@/features/feature.enum';
import { FeatureRequestsService } from '@/features/services/feature-requests.service';
import { FeaturesService } from '@/features/services/features.service';
import { MailerService } from '@/mailer/services/mailer.service';
import { User } from '@/users/entities/user.entity';

describe('FeatureRequestsService', () => {
  const features = [
    { featureId: 1, code: FeatureEnum.CATEGORIES, isActive: true },
    { featureId: 2, code: FeatureEnum.WEBSITE, isActive: false },
    { featureId: 3, code: FeatureEnum.ORDERS, isActive: true },
    { featureId: 4, code: FeatureEnum.WAREHOUSES, isActive: true },
  ];
  const requests = { find: jest.fn(), upsert: jest.fn() };
  const mailer = { sendFeatureRequestMail: jest.fn() };
  const service = new FeatureRequestsService(
    {
      find: jest.fn().mockResolvedValue(features),
      findOneByOrFail: jest.fn().mockResolvedValue(features[3]),
    } as unknown as Repository<Feature>,
    requests as unknown as Repository<FeatureRequest>,
    {
      findOneByOrFail: jest
        .fn()
        .mockResolvedValue({ companyId: 4, name: 'Bar' }),
    } as unknown as Repository<Company>,
    {
      findEnabled: jest.fn().mockResolvedValue([FeatureEnum.CATEGORIES]),
    } as unknown as FeaturesService,
    mailer as unknown as MailerService,
  );
  const user = { userId: 7, companyId: 4, email: 'a@b.rs' } as User;

  beforeEach(() => {
    jest.clearAllMocks();
    requests.find.mockResolvedValue([]);
  });

  it('should not offer a switched off feature nor what requires it', async () => {
    const catalog = await service.findCatalog(user);

    expect(catalog.map((f) => [f.code, f.isEnabled])).toEqual([
      ['categories', true],
      ['warehouses', false],
    ]);
  });

  it('should not offer the PDF of a proforma, only a super admin gives it', async () => {
    features.push({
      featureId: 5,
      code: FeatureEnum.PROFORMA_PDF,
      isActive: true,
    });

    const catalog = await service.findCatalog(user);
    features.pop();

    expect(catalog.map((f) => f.code)).not.toContain('proformaPdf');
  });

  it('should save the request and send the mail', async () => {
    await service.request(FeatureEnum.WAREHOUSES, user);

    expect(requests.upsert).toHaveBeenCalledWith(
      { companyId: 4, featureId: 4, userId: 7 },
      ['companyId', 'featureId'],
    );
    expect(mailer.sendFeatureRequestMail).toHaveBeenCalled();
  });

  it('should not send the mail twice', async () => {
    requests.find.mockResolvedValue([{ featureId: 4 }]);

    await service.request(FeatureEnum.WAREHOUSES, user);

    expect(mailer.sendFeatureRequestMail).not.toHaveBeenCalled();
  });

  it('should refuse what the company has or what is not offered', async () => {
    for (const code of [FeatureEnum.CATEGORIES, FeatureEnum.ORDERS]) {
      await expect(service.request(code, user)).rejects.toThrow(
        BadRequestException,
      );
    }
  });
});
