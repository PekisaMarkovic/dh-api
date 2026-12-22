import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateProformaItemDto {
  @ApiProperty()
  @IsInt()
  productId: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({
    required: false,
    example: 2.5,
    description:
      'Price per unit for this proforma only, the price of the product is used when it is missing',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(99999999)
  unitPrice?: number;

  @ApiProperty({
    required: false,
    example: 10,
    description:
      'Discount in percent, 0 - 100, lowers the price of this product',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  discountPercent?: number;
}

export class CreateProformaDto {
  @ApiProperty()
  @IsInt()
  warehouseId: number;

  @ApiProperty({ required: false, description: 'The buyer, can be left out' })
  @IsOptional()
  @IsInt()
  customerId?: number;

  @ApiProperty({
    required: false,
    example: 'Darko Dakic',
    description: 'A buyer typed by hand, used when customerId is left out',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @ApiProperty({ type: [CreateProformaItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateProformaItemDto)
  items: CreateProformaItemDto[];
}

export class UpdateProformaDto {
  @ApiProperty({
    required: false,
    nullable: true,
    description:
      'The buyer. Left out = unchanged, null = no buyer. The warehouse can not be changed',
  })
  @IsOptional()
  @IsInt()
  customerId?: number | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'Darko Dakic',
    description:
      'A buyer typed by hand, used when customerId is null or left out',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string | null;

  @ApiProperty({
    type: [CreateProformaItemDto],
    description: 'All the items of the proforma, they replace the old ones',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateProformaItemDto)
  items: CreateProformaItemDto[];
}

export class CreateProformaPaymentDto {
  @ApiProperty({ example: 30000, description: 'With VAT' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(99999999)
  amount: number;

  @ApiProperty({ example: '2026-12-22', description: 'The day it was brought' })
  @IsDateString()
  paidOn: string;
}
