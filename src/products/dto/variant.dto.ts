import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateVariantDto {
  @ApiProperty()
  @IsInt()
  variantTypeId: number;

  @ApiProperty({ example: '0.33L' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isReturnable?: boolean;

  @ApiPropertyOptional({
    description: 'The products that have it from now on',
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  productIds?: number[];
}

export class UpdateVariantDto extends PartialType(
  OmitType(CreateVariantDto, ['variantTypeId'] as const),
) {}
