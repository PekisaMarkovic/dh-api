import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { FindBalancesDto } from '@/packaging/dto/find-balances.dto';
import {
  CreatePackagingReturnDto,
  AddPackagingDto,
} from '@/packaging/dto/packaging.dto';
import { PackagingService } from '@/packaging/services/packaging.service';
import { User } from '@/users/entities/user.entity';
import { RequireFeature } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';

@Controller('packaging')
@RequireFeature(FeatureEnum.PACKAGING)
@ApiTags('Packaging')
@ApiBearerAuth('access-token')
export class PackagingController {
  constructor(private readonly packagingService: PackagingService) {}

  @Get()
  @ApiOperation({ summary: 'A page of the products with returnable packaging' })
  findAll(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.packagingService.findAll(user, query);
  }

  @Get('options')
  @ApiOperation({ summary: 'The products that can still be added' })
  findOptions(@CurrentUser() user: User) {
    return this.packagingService.findOptions(user);
  }

  @Get('balances')
  @ApiOperation({ summary: 'A page of what each customer has to bring back' })
  findBalances(@CurrentUser() user: User, @Query() query: FindBalancesDto) {
    return this.packagingService.findBalances(user, query);
  }

  @Get('balances/filters')
  @ApiOperation({ summary: 'The buyers and products of the balances' })
  findBalanceFilters(@CurrentUser() user: User) {
    return this.packagingService.findBalanceFilters(user);
  }

  @Post('returns')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'A customer brought packaging back' })
  addReturn(@Body() dto: CreatePackagingReturnDto, @CurrentUser() user: User) {
    return this.packagingService.addReturn(dto, user);
  }

  @Post()
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'A product gets returnable packaging' })
  add(@Body() dto: AddPackagingDto, @CurrentUser() user: User) {
    return this.packagingService.setPackaging(dto.productId, true, user);
  }

  @Delete(':productId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'A product no longer has returnable packaging' })
  remove(
    @Param('productId', ParseIntPipe) productId: number,
    @CurrentUser() user: User,
  ) {
    return this.packagingService.setPackaging(productId, false, user);
  }
}
