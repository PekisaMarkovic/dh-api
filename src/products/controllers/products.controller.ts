import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '@/auth/decorators';
import { ClientRoleEnums } from '@/auth/enums';
import { User } from '@/users/entities/user.entity';
import { ProductsService } from '@/products/services/products.service';
import { CreateProductDto, UpdateProductDto } from '@/products/dto/product.dto';
import { FindProductsDto } from '@/products/dto/find-products.dto';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/storage/storage.constants';
import { RequireFeature } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';

@Controller('products')
@RequireFeature(FeatureEnum.PRODUCTS)
@ApiTags('Products')
@ApiBearerAuth('access-token')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({
    summary:
      'A page of products sorted by name, optionally of one warehouse and searched by name or code',
  })
  findAll(@CurrentUser() user: User, @Query() query: FindProductsDto) {
    return this.productsService.findAll(user, query);
  }

  @Get('next-code')
  @ApiOperation({
    summary:
      'The first free article code of the warehouse company, to prefill the new product form',
  })
  nextCode(
    @Query('warehouseId', ParseIntPipe) warehouseId: number,
    @CurrentUser() user: User,
  ) {
    return this.productsService.nextCode(warehouseId, user);
  }

  @Get(':productId')
  @ApiOperation({ summary: 'Get a product' })
  findOne(
    @Param('productId', ParseIntPipe) productId: number,
    @CurrentUser() user: User,
  ) {
    return this.productsService.findOne(productId, user);
  }

  @Post()
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Create a product in a warehouse' })
  create(@Body() dto: CreateProductDto, @CurrentUser() user: User) {
    return this.productsService.create(dto, user);
  }

  @Patch(':productId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Update a product (name, price, quantity)' })
  update(
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: User,
  ) {
    return this.productsService.update(productId, dto, user);
  }

  @Put(':productId/image')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({
    summary:
      'Upload the image of a product (jpg, png, webp...). It is saved as a WebP, at most 1200x1200. Replaces the old one.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        altText: {
          type: 'string',
          description: 'Alt text, the product name by default',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: IMAGE_MAX_UPLOAD_BYTES } }),
  )
  setImage(
    @Param('productId', ParseIntPipe) productId: number,
    @UploadedFile() file: Express.Multer.File,
    @Body('altText') altText: string | undefined,
    @CurrentUser() user: User,
  ) {
    return this.productsService.setImage(
      productId,
      file,
      user,
      typeof altText === 'string' ? altText.slice(0, 255) : undefined,
    );
  }

  @Delete(':productId/image')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Delete the image of a product' })
  removeImage(
    @Param('productId', ParseIntPipe) productId: number,
    @CurrentUser() user: User,
  ) {
    return this.productsService.removeImage(productId, user);
  }

  @Delete(':productId')
  @Roles(ClientRoleEnums.SUPER_ADMIN, ClientRoleEnums.ADMIN)
  @ApiOperation({ summary: 'Soft delete a product' })
  remove(
    @Param('productId', ParseIntPipe) productId: number,
    @CurrentUser() user: User,
  ) {
    return this.productsService.remove(productId, user);
  }
}
