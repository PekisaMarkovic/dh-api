import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import {
  CategoryIdsQuery,
  DrinkSort,
  DrinkSortQuery,
} from '@/drinks/dto/find-drinks.dto';

/** ?page=1&limit=20&search=text&categoryIds=1,4&sort=price_asc */
export class PublicDrinksQueryDto extends PaginationQueryDto {
  @CategoryIdsQuery()
  categoryIds?: number[];

  @DrinkSortQuery()
  sort?: DrinkSort;
}
