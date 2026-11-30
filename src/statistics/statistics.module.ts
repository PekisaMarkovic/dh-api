import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { StatisticsController } from '@/statistics/controllers/statistics.controller';
import { StatisticsService } from '@/statistics/services/statistics.service';
import { StockAlertsModule } from '@/stock-alerts/stock-alerts.module';

@Module({
  imports: [TypeOrmModule.forFeature([Proforma]), StockAlertsModule],
  controllers: [StatisticsController],
  providers: [StatisticsService],
})
export class StatisticsModule {}
