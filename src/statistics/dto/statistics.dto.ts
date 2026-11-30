import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601 } from 'class-validator';

export class DateRangeQueryDto {
  @ApiProperty({ example: '2026-10-01', description: 'First day, included' })
  @IsISO8601({ strict: true })
  from: string;

  @ApiProperty({ example: '2026-10-31', description: 'Last day, included' })
  @IsISO8601({ strict: true })
  to: string;
}
