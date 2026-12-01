import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from '@/notifications/entities/notification.entity';
import { NotificationsController } from '@/notifications/controllers/notifications.controller';
import { NotificationsService } from '@/notifications/services/notifications.service';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { UsersModule } from '@/users/users.module';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, Proforma]), UsersModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
