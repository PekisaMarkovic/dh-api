import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { RequireFeature } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';
import { CreateVariantDto, UpdateVariantDto } from '@/products/dto/variant.dto';
import { VariantsService } from '@/products/services/variants.service';
import { User } from '@/users/entities/user.entity';

@Controller('variants')
@RequireFeature(FeatureEnum.PRODUCTS)
@ApiTags('Variants')
@ApiBearerAuth('access-token')
export class VariantsController {
  constructor(private readonly variantsService: VariantsService) {}

  @Get()
  @ApiOperation({ summary: 'The types of variants and the company variants' })
  findAll(@CurrentUser() user: User) {
    return this.variantsService.findAll(user);
  }

  @Get('product-types')
  @ApiOperation({ summary: 'The types of products the company has' })
  findProductTypes(@CurrentUser() user: User) {
    return this.variantsService.findProductTypes(user);
  }

  @Get('product-options')
  @ApiOperation({ summary: 'The products to pick for a returnable package' })
  findProductOptions(@CurrentUser() user: User) {
    return this.variantsService.findProductOptions(user);
  }

  @Patch(':variantId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Changes a variant and the products that have it' })
  update(
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() dto: UpdateVariantDto,
    @CurrentUser() user: User,
  ) {
    return this.variantsService.update(variantId, dto, user);
  }

  @Post()
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'A new variant, e.g. 0.33L' })
  create(@Body() dto: CreateVariantDto, @CurrentUser() user: User) {
    return this.variantsService.create(dto, user);
  }
}
