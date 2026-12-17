import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PRODUCT_DESCRIPTION_MAX } from '@/products/entities/product.entity';

export class CreateProductDto {
  @ApiProperty({
    description: 'Article code, unique in the company',
    example: '352',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

  @ApiProperty({
    description: 'Without the variants, their values are added to it',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiProperty({
    required: false,
    type: [Number],
    description: 'On an update the sent list replaces the old one',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsInt({ each: true })
  variantIds?: number[];

  @ApiProperty({
    required: false,
    description: 'The first type of the company when it is not sent',
  })
  @IsOptional()
  @IsInt()
  productTypeId?: number;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'Lagano pilsner pivo, osvežavajuće i pitko.',
    description: `A short description for the site, at most ${PRODUCT_DESCRIPTION_MAX} characters. Empty removes it`,
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(PRODUCT_DESCRIPTION_MAX)
  description?: string | null;

  @ApiProperty({ example: 2304.5, description: 'Up to 3 decimals' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(99999999)
  price: number;

  @ApiProperty({
    example: 24,
    description: 'Units in stock, can be below zero after a proforma',
  })
  @IsInt()
  quantity: number;

  @ApiProperty({
    required: false,
    example: 12,
    description: 'Orange warning when the quantity falls below this, 0 = off',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  warningQuantity?: number;

  @ApiProperty({
    required: false,
    example: 5,
    description: 'Red, has to be bought again, below this, 0 = off',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  criticalQuantity?: number;

  @ApiProperty({
    required: false,
    description: 'True: the product is not shown on the site',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isHiddenOnWeb?: boolean;

  @ApiProperty()
  @IsInt()
  warehouseId: number;

  @ApiProperty({
    required: false,
    type: [Number],
    example: [1, 4],
    description:
      'The categories of the product (categories of its company). On an update the sent list replaces the old one, [] removes all',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  categoryIds?: number[];
}

export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['warehouseId'] as const),
) {}
