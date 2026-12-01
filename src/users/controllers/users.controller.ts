import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Patch,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles, CurrentUser } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { UpdateProfileDto } from '@/users/dto';
import { User } from '@/users/entities/user.entity';
import { UsersService } from '@/users/services/users.service';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/storage/storage.constants';

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth('access-token')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(ClientRoleEnums.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get a users' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Return the user.',
    type: [User],
  })
  getUsers() {
    return this.usersService.getUsers();
  }

  @Get('profile')
  @ApiOperation({ summary: 'Get currently logged user' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Return the user.',
    type: User,
  })
  getProfile(@CurrentUser() user: User) {
    return user;
  }

  @Patch('profile')
  @ApiOperation({
    summary: 'Update phone number, date of birth and language of current user',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Return the user.',
    type: User,
  })
  patchUserProfile(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    return this.usersService.patchUserProfile(user.email, dto);
  }

  @Put('profile/image')
  @ApiOperation({
    summary:
      'Upload the profile picture of the current user (jpg, png, webp...). It is saved as a WebP, at most 512x512. Replaces the old one.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: IMAGE_MAX_UPLOAD_BYTES } }),
  )
  setProfileImage(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.setProfileImage(user.email, file);
  }

  @Delete('profile/image')
  @ApiOperation({ summary: 'Delete the profile picture of the current user' })
  removeProfileImage(@CurrentUser() user: User) {
    return this.usersService.removeProfileImage(user.email);
  }
}
