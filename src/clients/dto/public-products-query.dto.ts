import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import {
  CategoryIdsQuery,
  ProductSort,
  ProductSortQuery,
} from '@/products/dto/find-products.dto';

/** ?page=1&limit=20&search=text&categoryIds=1,4&sort=price_asc */
export class PublicProductsQueryDto extends PaginationQueryDto {
  @CategoryIdsQuery()
  categoryIds?: number[];

  @ProductSortQuery()
  sort?: ProductSort;
}
