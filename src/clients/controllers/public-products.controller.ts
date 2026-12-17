import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/auth/decorators';
import { CurrentClient } from '@/clients/decorators/current-client.decorator';
import { Client } from '@/clients/entities/client.entity';
import { ClientAccessGuard } from '@/clients/guards/client-access.guard';
import { PublicProductsQueryDto } from '@/clients/dto/public-products-query.dto';
import { PublicProductsService } from '@/clients/services/public-products.service';

/** Routes for the white label sites, no login: the site is known by the GUID of its client */
@Controller('public/products')
@ApiTags('Public')
@ApiHeader({
  name: 'X-Access-Key',
  description: 'The GUID of the client (clients.client_id)',
  required: true,
})
@Public()
@UseGuards(ClientAccessGuard)
export class PublicProductsController {
  constructor(private readonly publicProductsService: PublicProductsService) {}

  @Get()
  @ApiOperation({
    summary:
      'A page of the products of the company of the client, sorted by name (the menu of the site)',
  })
  findAll(
    @CurrentClient() client: Client,
    @Query() query: PublicProductsQueryDto,
  ) {
    return this.publicProductsService.findAll(client, query);
  }

  @Get('categories')
  @ApiOperation({
    summary:
      'The categories of the company of the client that have products, sorted by name, with slug and productsCount (the filter of the menu)',
  })
  categories(@CurrentClient() client: Client) {
    return this.publicProductsService.categories(client);
  }
}
