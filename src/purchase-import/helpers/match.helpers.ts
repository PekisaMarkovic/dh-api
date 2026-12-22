import { Variant } from '@/products/entities/variant.entity';
import { isPackage } from '@/products/product.name';

/** Lowercase, no diacritics, only letters and digits split in tokens: "Coca-Cola 1,5L" -> ["coca","cola","1","5l"] */
export const toTokens = (value: string): string[] =>
  value
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** 0..1, how much of the two names is shared; the order of the words does not matter */
export const nameSimilarity = (a: string, b: string): number => {
  const first = new Set(toTokens(a));
  const second = new Set(toTokens(b));

  if (!first.size || !second.size) {
    return 0;
  }

  const shared = [...first].filter((token) => second.has(token)).length;

  return shared / Math.max(first.size, second.size);
};

/** The product that is the best match for the name, only when it is a good enough match */
export const findBestMatch = <T extends { name: string }>(
  name: string,
  products: T[],
  minScore = 0.6,
): T | null => {
  let best: T | null = null;
  let bestScore = 0;

  for (const product of products) {
    const score = nameSimilarity(name, product.name);

    if (score > bestScore) {
      best = product;
      bestScore = score;
    }
  }

  return bestScore >= minScore ? best : null;
};

/** "0,33 l" and "0.33L" are the same size */
const normalizeVariant = (value: string) =>
  value.toLowerCase().replace(',', '.').replace(/\s+/g, '');

/**
 * The product of the line: the same size and the same package (0.33L is not 0.5L, PB is not PET),
 * then the closest base name. Null when none fits: the user picks it.
 */
export const findProductForLine = <
  T extends { name: string; baseName: string | null; variants?: Variant[] },
>(
  line: { name: string; baseName: string; size: string; package: string },
  products: T[],
): T | null => {
  const size = normalizeVariant(line.size);
  const pack = normalizeVariant(line.package);

  const candidates = products
    .filter((product) => {
      const variants = product.variants ?? [];
      const sizes = variants
        .filter((variant) => !isPackage(variant))
        .map((variant) => normalizeVariant(variant.value));
      const packs = variants
        .filter(isPackage)
        .map((variant) => normalizeVariant(variant.value));

      return sizes.join() === size && packs.join() === pack;
    })
    .map((product) => ({ product, name: product.baseName ?? product.name }));

  return findBestMatch(line.baseName || line.name, candidates)?.product ?? null;
};
