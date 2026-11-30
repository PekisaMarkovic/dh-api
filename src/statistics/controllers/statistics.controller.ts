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

  @Get('sales-trend')
  @ApiOperation({
    summary:
      'Issued and paid per day (week or month for long periods) and the issued amount of the period before',
  })
  getSalesTrend(@CurrentUser() user: User, @Query() query: DateRangeQueryDto) {
    return this.statisticsService.getSalesTrend(user, query);
  }

  @Get('top-drinks')
  @ApiOperation({
    summary: 'The 10 drinks that brought the most money between two days',
  })
  getTopDrinks(@CurrentUser() user: User, @Query() query: DateRangeQueryDto) {
    return this.statisticsService.getTopDrinks(user, query);
  }

  @Get('low-stock')
  @ApiOperation({
    summary: 'The drinks that are low right now: critical (red) and warning',
  })
  getLowStock(@CurrentUser() user: User) {
    return this.statisticsService.getLowStock(user);
  }
}
