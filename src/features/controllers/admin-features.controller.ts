import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import {
  CreateFeatureDto,
  SetCompanyFeatureDto,
  SetFeatureActiveDto,
} from '@/features/dto/feature-admin.dto';
import { FeatureAdminService } from '@/features/services/feature-admin.service';

@Controller('admin/features')
@ApiTags('Admin')
@ApiBearerAuth('access-token')
@Roles(ClientRoleEnums.SUPER_ADMIN)
export class AdminFeaturesController {
  constructor(private readonly featureAdminService: FeatureAdminService) {}

  @Get()
  findAll() {
    return this.featureAdminService.findAll();
  }

  @Post()
  create(@Body() dto: CreateFeatureDto) {
    return this.featureAdminService.create(dto.code);
  }

  @Patch(':featureId')
  setActive(
    @Param('featureId', ParseIntPipe) featureId: number,
    @Body() dto: SetFeatureActiveDto,
  ) {
    return this.featureAdminService.setActive(featureId, dto.isActive);
  }

  @Get('requests')
  findRequests() {
    return this.featureAdminService.findRequests();
  }

  @Get(':featureId/companies')
  findCompanies(@Param('featureId', ParseIntPipe) featureId: number) {
    return this.featureAdminService.findCompanies(featureId);
  }

  @Get('companies/:companyId')
  findForCompany(@Param('companyId', ParseIntPipe) companyId: number) {
    return this.featureAdminService.findForCompany(companyId);
  }

  @Put('companies/:companyId/:featureId')
  setForCompany(
    @Param('companyId', ParseIntPipe) companyId: number,
    @Param('featureId', ParseIntPipe) featureId: number,
    @Body() dto: SetCompanyFeatureDto,
  ) {
    return this.featureAdminService.setForCompany(
      companyId,
      featureId,
      dto.isEnabled,
    );
  }
}
