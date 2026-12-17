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
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/storage/storage.constants';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { User } from '@/users/entities/user.entity';
import { CompaniesService } from '@/companies/services/companies.service';
import {
  CreateCompanyDto,
  UpdateCompanyDto,
} from '@/companies/dto/company.dto';

@Controller('companies')
@ApiTags('Companies')
@ApiBearerAuth('access-token')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @ApiOperation({ summary: 'Get all companies' })
  findAll(@CurrentUser() user: User) {
    return this.companiesService.findAll(user);
  }

  @Get(':companyId')
  @ApiOperation({ summary: 'Get a company with its warehouses' })
  findOne(
    @Param('companyId', ParseIntPipe) companyId: number,
    @CurrentUser() user: User,
  ) {
    this.companiesService.assertCanAccess(user, companyId);

    return this.companiesService.findOne(companyId);
  }

  @Get(':companyId/users')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'A page of the users that belong to the company, searched by name or email',
  })
  findUsers(
    @Param('companyId', ParseIntPipe) companyId: number,
    @CurrentUser() user: User,
    @Query() query: PaginationQueryDto,
  ) {
    this.companiesService.assertCanAccess(user, companyId);

    return this.companiesService.findUsersPage(companyId, query);
  }

  @Post()
  @Roles(ClientRoleEnums.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a company' })
  create(@Body() dto: CreateCompanyDto) {
    return this.companiesService.create(dto);
  }

  @Patch(':companyId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Update a company' })
  update(
    @Param('companyId', ParseIntPipe) companyId: number,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() user: User,
  ) {
    this.companiesService.assertCanAccess(user, companyId);

    return this.companiesService.update(companyId, dto);
  }

  @Put(':companyId/logo')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'Upload the logo of a company (jpg, png, webp...). It is saved as a WebP, at most 512x512. Replaces the old one.',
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
  setLogo(
    @Param('companyId', ParseIntPipe) companyId: number,
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.companiesService.assertCanAccess(user, companyId);

    return this.companiesService.setLogo(companyId, file);
  }

  @Delete(':companyId/logo')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Delete the logo of a company' })
  removeLogo(
    @Param('companyId', ParseIntPipe) companyId: number,
    @CurrentUser() user: User,
  ) {
    this.companiesService.assertCanAccess(user, companyId);

    return this.companiesService.removeLogo(companyId);
  }

  @Delete(':companyId')
  @Roles(ClientRoleEnums.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Soft delete a company with its warehouses and products',
  })
  remove(@Param('companyId', ParseIntPipe) companyId: number) {
    return this.companiesService.remove(companyId);
  }
}
