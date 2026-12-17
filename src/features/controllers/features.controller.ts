import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/auth/decorators';
import { FeaturesService } from '@/features/services/features.service';
import { User } from '@/users/entities/user.entity';

@Controller('features')
@ApiTags('Features')
@ApiBearerAuth('access-token')
export class FeaturesController {
  constructor(private readonly featuresService: FeaturesService) {}

  @Get()
  @ApiOperation({
    summary:
      'The features of the company of the user (the dashboard shows only their pages)',
  })
  findMine(@CurrentUser() user: User) {
    return this.featuresService.findEnabled(user.companyId);
  }
}
