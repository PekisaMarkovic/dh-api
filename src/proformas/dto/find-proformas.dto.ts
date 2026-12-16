import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';

export class FindProformasDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Only the proformas of this customer' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  customerId?: number;

  @ApiPropertyOptional({ enum: ProformaStatusEnums })
  @IsOptional()
  @IsEnum(ProformaStatusEnums)
  status?: ProformaStatusEnums;
}
