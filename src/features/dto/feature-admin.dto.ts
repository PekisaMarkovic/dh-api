import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, Matches } from 'class-validator';

export class CreateFeatureDto {
  @ApiProperty({ example: 'reservations' })
  @Matches(/^[a-z][a-zA-Z0-9]{1,49}$/, {
    message: 'code is 2 - 50 letters and digits, starting with a small letter',
  })
  code: string;
}

export class SetFeatureActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class SetCompanyFeatureDto {
  @ApiProperty()
  @IsBoolean()
  isEnabled: boolean;
}
