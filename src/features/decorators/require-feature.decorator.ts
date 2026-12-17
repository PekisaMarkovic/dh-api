import { SetMetadata } from '@nestjs/common';
import { FeatureEnum } from '@/features/feature.enum';

export const FEATURES_METADATA_KEY = 'features_decorator_key';

/** The route works only for a company that has all of these features */
export const RequireFeature = (...features: FeatureEnum[]) =>
  SetMetadata(FEATURES_METADATA_KEY, features);
