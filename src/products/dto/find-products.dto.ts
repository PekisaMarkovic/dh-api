import { ApiProperty } from '@nestjs/swagger';
import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';

/** ?categoryIds=1,4: only the products in any of these categories (the dashboard and the site) */
export const CategoryIdsQuery = () =>
  applyDecorators(
    ApiPropertyOptional({
      type: String,
      example: '1,4',
      description:
        'Only the products in any of these categories (ids separated by commas)',
    }),
    IsOptional(),
    Transform(({ value }: { value: unknown }) =>
      String(value)
        .split(',')
        .filter(Boolean)
        .map((id) => Number(id)),
    ),
    IsArray(),
    ArrayMaxSize(50),
    IsInt({ each: true }),
    Min(1, { each: true }),
  );

export enum ProductStockLevel {
  /** orange: below the warning quantity, but not yet critical */
  WARNING = 'warning',
  /** red: below the critical quantity, has to be bought again */
  CRITICAL = 'critical',
}

export enum ProductSort {
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
}

/** ?sort=price_asc: by price (the dashboard and the site) */
export const ProductSortQuery = () =>
  applyDecorators(
    ApiPropertyOptional({
      enum: ProductSort,
      description:
        'Sort by price; without it: newest first in the dashboard, by name on the site',
    }),
    IsOptional(),
    IsEnum(ProductSort),
  );

export class FindProductsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Only the products of this warehouse' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;

  @ApiPropertyOptional({
    enum: ProductStockLevel,
    description:
      'warning = orange, critical = red (below zero is always critical)',
  })
  @IsOptional()
  @IsEnum(ProductStockLevel)
  stockLevel?: ProductStockLevel;

  @CategoryIdsQuery()
  categoryIds?: number[];

  @ProductSortQuery()
  sort?: ProductSort;

  @ApiProperty({ required: false, description: 'One tab of the products' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  productTypeId?: number;
}
