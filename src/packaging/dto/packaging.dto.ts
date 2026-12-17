import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class AddPackagingDto {
  @ApiProperty()
  @IsInt()
  productId: number;
}

export class CreatePackagingReturnDto {
  @ApiProperty({ required: false, nullable: true })
  @ValidateIf((dto: CreatePackagingReturnDto) => dto.customerId != null)
  @IsInt()
  customerId?: number | null;

  @ApiProperty({
    required: false,
    nullable: true,
    description: 'The proforma that owes, needed when there is no customerId',
  })
  @ValidateIf((dto: CreatePackagingReturnDto) => dto.customerId == null)
  @IsInt()
  proformaId?: number | null;

  @ApiProperty()
  @IsInt()
  productId: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity: number;
}
