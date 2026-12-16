import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class AddPackagingDto {
  @ApiProperty()
  @IsInt()
  drinkId: number;
}

export class CreatePackagingReturnDto {
  @ApiProperty()
  @IsInt()
  customerId: number;

  @ApiProperty()
  @IsInt()
  drinkId: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity: number;
}
