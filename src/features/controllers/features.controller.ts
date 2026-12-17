import { Controller, Get, Param, ParseEnumPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { FeatureEnum } from '@/features/feature.enum';
import { FeatureRequestsService } from '@/features/services/feature-requests.service';
import { FeaturesService } from '@/features/services/features.service';
import { User } from '@/users/entities/user.entity';

@Controller('features')
@ApiTags('Features')
@ApiBearerAuth('access-token')
export class FeaturesController {
  constructor(
    private readonly featuresService: FeaturesService,
    private readonly featureRequestsService: FeatureRequestsService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'The features of the company of the user (the dashboard shows only their pages)',
  })
  findMine(@CurrentUser() user: User) {
    return this.featuresService.findEnabled(user.companyId);
  }

  @Get('catalog')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'Every offered feature: does the company have it, did it ask for it',
  })
  findCatalog(@CurrentUser() user: User) {
    return this.featureRequestsService.findCatalog(user);
  }

  @Post(':code/request')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Ask for a feature the company does not have' })
  request(
    @Param('code', new ParseEnumPipe(FeatureEnum)) code: FeatureEnum,
    @CurrentUser() user: User,
  ) {
    return this.featureRequestsService.request(code, user);
  }
}
