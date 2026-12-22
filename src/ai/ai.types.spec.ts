import { cleanItems, composeTitle, purchasePrompt } from '@/ai/ai.types';

const OPTIONS = { sizes: ['0.33L', '2L'], packages: ['PB', 'PET'] };

describe('ai.types', () => {
  describe('cleanItems', () => {
    it('should keep only the sizes and the packages of the company', () => {
      expect(
        cleanItems(
          [
            {
              name: 'CC 2 pb',
              baseName: 'Coca-Cola',
              size: '2l',
              package: 'PB',
              quantity: 1,
            },
            {
              name: 'FANTA',
              baseName: 'Fanta',
              size: '9L',
              package: 'KUTIJA',
              quantity: 1,
            },
          ],
          OPTIONS,
        ).map(({ size, package: pack }) => [size, pack]),
      ).toEqual([
        ['2L', 'PB'],
        ['', ''],
      ]);
    });

    it('should use the name when the AI gave no base name', () => {
      expect(
        cleanItems([{ name: ' FANTA 1.5L ', quantity: 2 }], OPTIONS),
      ).toEqual([
        {
          name: 'FANTA 1.5L',
          baseName: 'FANTA 1.5L',
          size: '',
          package: '',
          quantity: 2,
        },
      ]);
    });

    it('should cut the decimals of a quantity', () => {
      expect(
        cleanItems([{ name: 'FANTA', quantity: 2.9 }], OPTIONS)[0].quantity,
      ).toBe(2);
    });

    it('should drop the lines without a name or a quantity', () => {
      expect(
        cleanItems(
          [
            { name: '   ', quantity: 1 },
            { name: 'FANTA', quantity: 0 },
            { quantity: 1 },
          ],
          OPTIONS,
        ),
      ).toEqual([]);
    });
  });

  describe('purchasePrompt', () => {
    it('should list the sizes and the packages and say PB is returnable', () => {
      const prompt = purchasePrompt(OPTIONS);

      expect(prompt).toContain('Sizes: 0.33L, 2L');
      expect(prompt).toContain('Packages: PB, PET');
      expect(prompt).toContain('returnable');
    });
  });

  describe('composeTitle', () => {
    it('should join the buyer, the kind and the number of the document', () => {
      expect(
        composeTitle({
          buyerName: 'PRIVATNA ZURKA',
          documentType: 'Predracun',
          documentNumber: '40/26',
        }),
      ).toBe('PRIVATNA ZURKA Predracun 40/26');
    });

    it('should leave out what is missing', () => {
      expect(
        composeTitle({
          buyerName: '',
          documentType: 'Predracun',
          documentNumber: '40/26',
        }),
      ).toBe('Predracun 40/26');
      expect(composeTitle({ documentNumber: ' 40/26 ' })).toBe('40/26');
    });

    it('should return null when there is nothing', () => {
      expect(composeTitle({})).toBeNull();
      expect(
        composeTitle({ buyerName: ' ', documentType: '', documentNumber: '' }),
      ).toBeNull();
    });
  });
});
