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

@Controller('packaging')
@ApiTags('Packaging')
@ApiBearerAuth('access-token')
export class PackagingController {
  constructor(private readonly packagingService: PackagingService) {}

  @Get()
  @ApiOperation({ summary: 'A page of the drinks with returnable packaging' })
  findAll(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.packagingService.findAll(user, query);
  }

  @Get('options')
  @ApiOperation({ summary: 'The drinks that can still be added' })
  findOptions(@CurrentUser() user: User) {
    return this.packagingService.findOptions(user);
  }

  @Get('balances')
  @ApiOperation({ summary: 'A page of what each customer has to bring back' })
  findBalances(@CurrentUser() user: User, @Query() query: FindBalancesDto) {
    return this.packagingService.findBalances(user, query);
  }

  @Get('balances/buyers')
  @ApiOperation({ summary: 'A page of the buyers with the drinks they owe' })
  findBuyers(@CurrentUser() user: User, @Query() query: FindBalancesDto) {
    return this.packagingService.findBuyers(user, query);
  }

  @Get('balances/filters')
  @ApiOperation({ summary: 'The buyers and drinks of the balances' })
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
  @ApiOperation({ summary: 'A drink gets returnable packaging' })
  add(@Body() dto: AddPackagingDto, @CurrentUser() user: User) {
    return this.packagingService.setPackaging(dto.drinkId, true, user);
  }

  @Delete(':drinkId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'A drink no longer has returnable packaging' })
  remove(
    @Param('drinkId', ParseIntPipe) drinkId: number,
    @CurrentUser() user: User,
  ) {
    return this.packagingService.setPackaging(drinkId, false, user);
  }
}
