import { Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/auth/decorators';
import { User } from '@/users/entities/user.entity';
import { NotificationsService } from '@/notifications/services/notifications.service';

@Controller('notifications')
@ApiTags('Notifications')
@ApiBearerAuth('access-token')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary:
      'The newest notifications of the current user and how many are not read',
  })
  findMine(@CurrentUser() user: User) {
    return this.notificationsService.findMine(user);
  }

  @Patch('read-all')
  @ApiOperation({
    summary: 'Mark all notifications of the current user as read',
  })
  markAllRead(@CurrentUser() user: User) {
    return this.notificationsService.markAllRead(user);
  }

  @Patch(':notificationId/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  markRead(
    @Param('notificationId', ParseIntPipe) notificationId: number,
    @CurrentUser() user: User,
  ) {
    return this.notificationsService.markRead(notificationId, user);
  }
}
