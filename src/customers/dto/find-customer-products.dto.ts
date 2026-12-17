import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';

export class FindCustomerProductsDto {
  @ApiPropertyOptional({
    enum: ProformaStatusEnums,
    default: ProformaStatusEnums.ACTIVE,
    description: 'The proformas that are counted, active = not paid yet',
  })
  @IsOptional()
  @IsEnum(ProformaStatusEnums)
  status: ProformaStatusEnums = ProformaStatusEnums.ACTIVE;
}
