import { Variant } from '@/products/entities/variant.entity';
import { composeName, isReturnable } from '@/products/product.name';

const variant = (value: string, position: number) =>
  ({ value, variantType: { position } }) as Variant;

describe('composeName', () => {
  it('should put the variants after the name, in the order of their types', () => {
    expect(
      composeName(' COCA COLA ', [variant('PB', 2), variant('0.33L', 1)]),
    ).toBe('COCA COLA 0.33L PB');
  });

  it('should order several variants by number first, whatever was picked first', () => {
    expect(
      composeName('COLA', [
        variant('PLASTIKA', 1),
        variant('PB', 2),
        variant('0.33L', 1),
      ]),
    ).toBe('COLA 0.33L PLASTIKA PB');
  });

  it('should leave a name without variants as it is', () => {
    expect(composeName('BABA VISNJA', [])).toBe('BABA VISNJA');
  });
});

describe('isReturnable', () => {
  it('should be true when one of the variants is returnable', () => {
    expect(
      isReturnable([
        { isReturnable: false },
        { isReturnable: true },
      ] as Variant[]),
    ).toBe(true);
    expect(isReturnable([{ isReturnable: false }] as Variant[])).toBe(false);
    expect(isReturnable([])).toBe(false);
  });
});
