import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { paginate } from 'nestjs-typeorm-paginate';
import { ILike, Repository } from 'typeorm';
import { Client } from '@/clients/entities/client.entity';
import { inCategories } from '@/categories/category.filter';
import { CategoriesService } from '@/categories/services/categories.service';
import { PublicProductDto } from '@/clients/dto/public-product.dto';
import { PublicProductsQueryDto } from '@/clients/dto/public-products-query.dto';
import { toLikePattern } from '@/common/helpers';
import { productOrder } from '@/products/product.order';
import { Product } from '@/products/entities/product.entity';

@Injectable()
export class PublicProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly categoriesService: CategoriesService,
  ) {}

  /**
   * A page of the products of the company of the client (all its warehouses), sorted by name or price,
   * optionally searched by name and only in some categories (any of them)
   */
  async findAll(client: Client, query: PublicProductsQueryDto) {
    const pattern = toLikePattern(query.search);
    const base = {
      companyId: client.companyId,
      isHiddenOnWeb: false,
      ...(query.categoryIds?.length
        ? { productId: inCategories(query.categoryIds) }
        : {}),
    };

    const page = await paginate(this.productRepository, query, {
      where: pattern ? { ...base, name: ILike(pattern) } : base,
      order: productOrder(query.sort),
    });

    return {
      items: page.items.map((product) => PublicProductDto.from(product)),
      meta: page.meta,
    };
  }

  /** The categories of the company of the client that have products, sorted by name: the filter of the menu */
  async categories(client: Client) {
    const categories = await this.categoriesService.findWithProducts(
      client.companyId,
    );

    return categories.map(({ categoryId, name, slug, productsCount }) => ({
      categoryId,
      name,
      slug,
      productsCount,
    }));
  }
}
