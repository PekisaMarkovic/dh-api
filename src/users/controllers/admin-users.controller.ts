import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import {
  AdminUpdateUserDto,
  FindAdminUsersDto,
} from '@/users/dto/admin-user.dto';
import { UsersService } from '@/users/services/users.service';

/** The users page of dh-admin */
@Controller('admin/users')
@ApiTags('Admin')
@ApiBearerAuth('access-token')
@Roles(ClientRoleEnums.SUPER_ADMIN)
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'A page of all users, by company and name' })
  findAll(@Query() query: FindAdminUsersDto) {
    return this.usersService.findPageForAdmin(query);
  }

  @Patch(':userId')
  update(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.usersService.updateByAdmin(userId, dto);
  }

  @Delete(':userId')
  remove(@Param('userId', ParseIntPipe) userId: number) {
    return this.usersService.softDeleteByAdmin(userId);
  }

  @Post(':userId/restore')
  restore(@Param('userId', ParseIntPipe) userId: number) {
    return this.usersService.restoreByAdmin(userId);
  }
}
