import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';

export class FindBalancesDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Only what this buyer owes, the name as it is in the balances',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  productId?: number;

  @ApiPropertyOptional({ description: 'Only what this customer owes' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  customerId?: number;
}
