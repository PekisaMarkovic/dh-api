import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/auth/decorators';
import { User } from '@/users/entities/user.entity';
import { StatisticsService } from '@/statistics/services/statistics.service';
import { DateRangeQueryDto } from '@/statistics/dto/statistics.dto';

@Controller('statistics')
@ApiTags('Statistics')
@ApiBearerAuth('access-token')
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Get('proformas')
  @ApiOperation({
    summary:
      'Issued, paid and unpaid amounts of proformas between two days and the top 5 debtors',
  })
  getProformaStats(
    @CurrentUser() user: User,
    @Query() query: DateRangeQueryDto,
  ) {
    return this.statisticsService.getProformaStats(user, query);
  }
}
