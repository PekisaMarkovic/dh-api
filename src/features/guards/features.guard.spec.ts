import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequireFeature } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';
import { FeaturesGuard } from '@/features/guards/features.guard';
import { FeaturesService } from '@/features/services/features.service';

@RequireFeature(FeatureEnum.PACKAGING)
class Controller {}

describe('FeaturesGuard', () => {
  const featuresService = { has: jest.fn() };
  const guard = new FeaturesGuard(
    new Reflector(),
    featuresService as unknown as FeaturesService,
  );
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ user: { companyId: 4 } }) }),
    getHandler: () => () => undefined,
    getClass: () => Controller,
  } as unknown as ExecutionContext;

  it('should let in a company with the feature', async () => {
    featuresService.has.mockResolvedValue(true);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(featuresService.has).toHaveBeenCalledWith(4, 'packaging');
  });

  it('should refuse a company without it', async () => {
    featuresService.has.mockResolvedValue(false);

    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
