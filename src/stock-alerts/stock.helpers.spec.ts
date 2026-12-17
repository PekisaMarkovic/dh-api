import { getStockLevel } from '@/stock-alerts/stock.helpers';

describe('stock.helpers', () => {
  describe('getStockLevel', () => {
    const product = (
      quantity: number,
      warningQuantity = 12,
      criticalQuantity = 5,
    ) => ({
      quantity,
      warningQuantity,
      criticalQuantity,
    });

    it('should be ok when the quantity is not below any level', () => {
      expect(getStockLevel(product(12))).toBe('ok');
      expect(getStockLevel(product(100))).toBe('ok');
    });

    it('should be warning below the warning quantity', () => {
      expect(getStockLevel(product(11))).toBe('warning');
      expect(getStockLevel(product(5))).toBe('warning');
    });

    it('should be critical below the critical quantity', () => {
      expect(getStockLevel(product(4))).toBe('critical');
      expect(getStockLevel(product(0))).toBe('critical');
    });

    it('should be critical below zero, whatever the levels are', () => {
      expect(getStockLevel(product(-1))).toBe('critical');
      expect(getStockLevel(product(-1, 0, 0))).toBe('critical');
    });

    it('should not count the level itself as low', () => {
      expect(getStockLevel(product(5))).toBe('warning');
      expect(getStockLevel(product(12))).toBe('ok');
    });

    it('should ignore the warning level when it is 0 (off)', () => {
      expect(getStockLevel(product(3, 0, 0))).toBe('ok');
      expect(getStockLevel(product(3, 0, 5))).toBe('critical');
    });

    it('should ignore the critical level when it is 0 (off)', () => {
      expect(getStockLevel(product(0, 12, 0))).toBe('warning');
      expect(getStockLevel(product(12, 12, 0))).toBe('ok');
    });

    it('should be ok for a product at zero when both levels are off', () => {
      expect(getStockLevel(product(0, 0, 0))).toBe('ok');
    });
  });
});
