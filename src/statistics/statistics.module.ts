import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { StatisticsController } from '@/statistics/controllers/statistics.controller';
import { StatisticsService } from '@/statistics/services/statistics.service';

@Module({
  imports: [TypeOrmModule.forFeature([Proforma])],
  controllers: [StatisticsController],
  providers: [StatisticsService],
})
export class StatisticsModule {}
