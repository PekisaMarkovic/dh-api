import { FindOptionsOrder } from 'typeorm';
import { ProductSort } from '@/products/dto/find-products.dto';
import { Product } from '@/products/entities/product.entity';

/** By price when asked, otherwise by name; the id keeps the pages stable */
export const productOrder = (
  sort?: ProductSort,
): FindOptionsOrder<Product> => ({
  ...(sort ? { price: sort === ProductSort.PRICE_DESC ? 'DESC' : 'ASC' } : {}),
  name: 'ASC',
  productId: 'ASC',
});

/** The dashboard: newest first, or by price when asked */
export const dashboardProductOrder = (
  sort?: ProductSort,
): FindOptionsOrder<Product> => ({
  ...(sort ? { price: sort === ProductSort.PRICE_DESC ? 'DESC' : 'ASC' } : {}),
  createdAt: 'DESC',
  productId: 'DESC',
});
