import { FeatureEnum } from './feature.enum';

/** Given only by the super admin: a company does not see it in the catalog and can not ask for it */
export const NOT_OFFERED: FeatureEnum[] = [FeatureEnum.PROFORMA_PDF];

/** What a feature can not work without, it comes along for free */
export const FEATURE_REQUIRES: Record<FeatureEnum, FeatureEnum[]> = {
  [FeatureEnum.WAREHOUSES]: [],
  [FeatureEnum.CATEGORIES]: [],
  [FeatureEnum.PRODUCTS]: [FeatureEnum.WAREHOUSES, FeatureEnum.CATEGORIES],
  [FeatureEnum.DRINKS]: [FeatureEnum.PRODUCTS],
  [FeatureEnum.PROFORMAS]: [FeatureEnum.PRODUCTS],
  // what a customer owes is counted from the proformas
  [FeatureEnum.PACKAGING]: [FeatureEnum.PROFORMAS],
  [FeatureEnum.PURCHASE_IMPORT]: [FeatureEnum.PRODUCTS],
  [FeatureEnum.WEBSITE]: [FeatureEnum.PRODUCTS],
  [FeatureEnum.ORDERS]: [FeatureEnum.WEBSITE],
  [FeatureEnum.PROFORMA_PDF]: [FeatureEnum.PROFORMAS],
};

/**
 * The bought features and everything they require. A switched off feature (`off`) is left out,
 * and so is every feature that requires it.
 */
export const resolveFeatures = (
  bought: FeatureEnum[],
  off: FeatureEnum[] = [],
): FeatureEnum[] => {
  const blocked = new Set(off);
  const isAvailable = (feature: FeatureEnum): boolean =>
    !blocked.has(feature) && !!FEATURE_REQUIRES[feature]?.every(isAvailable);
  const result = new Set<FeatureEnum>();
  const add = (feature: FeatureEnum) => {
    result.add(feature);
    FEATURE_REQUIRES[feature].forEach(add);
  };

  bought.filter(isAvailable).forEach(add);

  return [...result];
};
