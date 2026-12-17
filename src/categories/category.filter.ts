import { FindOperator, Raw } from 'typeorm';

/**
 * A `where` condition on productId: only the products in any of these categories. A subquery instead of a join,
 * so the categories loaded with the products are all of their categories, not only the filtered ones.
 */
export const inCategories = (categoryIds: number[]): FindOperator<number> =>
  Raw(
    (alias) =>
      `${alias} IN (SELECT "product_id" FROM "product_categories" WHERE "category_id" IN (:...categoryIds))`,
    { categoryIds },
  );
