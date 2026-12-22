import {
  findBestMatch,
  findProductForLine,
  nameSimilarity,
  toTokens,
} from '@/purchase-import/helpers/match.helpers';

describe('match.helpers', () => {
  describe('toTokens', () => {
    it('should lowercase and split the text on everything that is not a letter or a digit', () => {
      expect(toTokens('Coca-Cola 1,5L')).toEqual(['coca', 'cola', '1', '5l']);
    });

    it('should remove diacritics', () => {
      expect(toTokens('ŠLJIVOVICA ČAČAK')).toEqual(['sljivovica', 'cacak']);
    });

    it('should turn đ into dj', () => {
      expect(toTokens('CEDEVITA POMORANĐA')).toEqual([
        'cedevita',
        'pomorandja',
      ]);
    });

    it('should return an empty list for an empty text', () => {
      expect(toTokens('  --  ')).toEqual([]);
    });
  });

  describe('nameSimilarity', () => {
    it('should be 1 for the same name', () => {
      expect(nameSimilarity('FANTA 1.5L', 'FANTA 1.5L')).toBe(1);
    });

    it('should not depend on the order of the words, the case or the diacritics', () => {
      expect(nameSimilarity('1.5L fanta', 'FANTA 1.5L')).toBe(1);
      expect(nameSimilarity('šljivovica 0.7L', 'SLJIVOVICA 0.7L')).toBe(1);
    });

    it('should be between 0 and 1 when only a part of the name is shared', () => {
      // "fanta" is shared, "1" and "5l" are not
      expect(nameSimilarity('FANTA 1.5L', 'FANTA 0.25L')).toBeCloseTo(1 / 3);
    });

    it('should be 0 when nothing is shared', () => {
      expect(nameSimilarity('FANTA', 'TUBORG')).toBe(0);
    });

    it('should be 0 when one of the names has no words', () => {
      expect(nameSimilarity('', 'FANTA')).toBe(0);
      expect(nameSimilarity('FANTA', '--')).toBe(0);
    });
  });

  describe('findBestMatch', () => {
    const products = [
      { productId: 1, name: 'FANTA 0.25L LIM' },
      { productId: 2, name: 'FANTA 1.5L' },
      { productId: 3, name: 'TUBORG 0.33L' },
    ];

    it('should return the product with the most similar name', () => {
      expect(findBestMatch('Fanta 1,5L', products)).toBe(products[1]);
    });

    it('should return null when no product is similar enough', () => {
      expect(findBestMatch('HENNESSY VS 0.7L', products)).toBeNull();
    });

    it('should return null when there are no products', () => {
      expect(findBestMatch('FANTA 1.5L', [])).toBeNull();
    });

    it('should respect the minimal score', () => {
      // 1 of 3 words is shared: 0.33, below the default 0.6 but above 0.3
      expect(findBestMatch('FANTA 2L LIM', [products[1]])).toBeNull();
      expect(findBestMatch('FANTA 2L LIM', [products[1]], 0.3)).toBe(
        products[1],
      );
    });
  });

  describe('findProductForLine', () => {
    const v = (value: string, code: string) => ({
      value,
      variantType: { code },
    });
    const products = [
      {
        productId: 1,
        name: 'COCA COLA 2L PET',
        baseName: 'COCA COLA',
        variants: [v('2L', 'variant'), v('PET', 'package')],
      },
      {
        productId: 2,
        name: 'COCA COLA 2L PB',
        baseName: 'COCA COLA',
        variants: [v('2L', 'variant'), v('PB', 'package')],
      },
      {
        productId: 3,
        name: 'COCA COLA 0.33L PB',
        baseName: 'COCA COLA',
        variants: [v('0.33L', 'variant'), v('PB', 'package')],
      },
    ] as unknown as Parameters<typeof findProductForLine>[1];
    const line = {
      name: 'CC',
      baseName: 'Coca-Cola',
      size: '2L',
      package: 'PB',
    };

    it('should take the product with the same size and package', () => {
      expect(findProductForLine(line, products)).toBe(products[1]);
      expect(findProductForLine({ ...line, package: 'PET' }, products)).toBe(
        products[0],
      );
      expect(findProductForLine({ ...line, size: '0,33 l' }, products)).toBe(
        products[2],
      );
    });

    it('should not guess when the size or the package is not the same', () => {
      expect(findProductForLine({ ...line, size: '1L' }, products)).toBeNull();
      expect(findProductForLine({ ...line, package: '' }, products)).toBeNull();
    });

    it('should take a base name that holds the words of the product, but prefer the closer one', () => {
      const jelen = [
        {
          productId: 1,
          name: 'JELEN 0.5L PB',
          baseName: 'JELEN',
          variants: [v('0.5L', 'variant'), v('PB', 'package')],
        },
        {
          productId: 2,
          name: 'COCA COLA 0.5L PB',
          baseName: 'COCA COLA',
          variants: [v('0.5L', 'variant'), v('PB', 'package')],
        },
        {
          productId: 3,
          name: 'COCA COLA ZERO 0.5L PB',
          baseName: 'COCA COLA ZERO',
          variants: [v('0.5L', 'variant'), v('PB', 'package')],
        },
      ] as unknown as Parameters<typeof findProductForLine>[1];
      const base = { name: '', size: '0.5L', package: 'PB' };

      expect(
        findProductForLine({ ...base, baseName: 'Jelen pivo' }, jelen),
      ).toBe(jelen[0]);
      expect(
        findProductForLine({ ...base, baseName: 'Coca-Cola' }, jelen),
      ).toBe(jelen[1]);
      expect(
        findProductForLine({ ...base, baseName: 'Coca-Cola Zero' }, jelen),
      ).toBe(jelen[2]);
    });

    it('should not take another drink with the same size and package', () => {
      expect(
        findProductForLine({ ...line, baseName: 'Pepsi' }, products),
      ).toBeNull();
    });
  });
});
