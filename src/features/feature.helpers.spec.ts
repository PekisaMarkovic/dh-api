import { FeatureEnum } from './feature.enum';
import { resolveFeatures } from './feature.helpers';

describe('resolveFeatures', () => {
  it('should bring along everything a feature requires', () => {
    expect(resolveFeatures([FeatureEnum.PACKAGING]).sort()).toEqual(
      ['categories', 'products', 'packaging', 'proformas', 'warehouses'].sort(),
    );
  });

  it('should give a company with a website no proformas and no orders', () => {
    expect(resolveFeatures([FeatureEnum.WEBSITE]).sort()).toEqual(
      ['categories', 'products', 'warehouses', 'website'].sort(),
    );
  });

  it('should drop a switched off feature and what requires it', () => {
    expect(
      resolveFeatures(
        [FeatureEnum.ORDERS, FeatureEnum.CATEGORIES],
        [FeatureEnum.WEBSITE],
      ),
    ).toEqual([FeatureEnum.CATEGORIES]);
  });

  it('should ignore a code the app does not know', () => {
    expect(resolveFeatures(['fishing' as FeatureEnum])).toEqual([]);
  });
});
