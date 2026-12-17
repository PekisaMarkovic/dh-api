import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CategoriesService } from '@/categories/services/categories.service';
import { In, Repository } from 'typeorm';
import { PublicProductDto } from '@/clients/dto/public-product.dto';
import {
  PublicSectionDto,
  PublicSiteDto,
  toPublicImage,
} from '@/clients/dto/public-site.dto';
import { ClientStatus } from '@/clients/client-status.enum';
import { Page } from '@/clients/entities/page.entity';
import { Section } from '@/clients/entities/section.entity';
import { SectionType } from '@/clients/website.types';
import { Client } from '@/clients/entities/client.entity';
import {
  DEFAULT_FEATURED_PRODUCTS,
  evenFeatured,
} from '@/clients/website.constants';
import { Product } from '@/products/entities/product.entity';
import { FeaturesService } from '@/features/services/features.service';
import { FeatureEnum } from '@/features/feature.enum';

/** Builds what a white label site shows: the general info, the published pages with their shown sections and the picked products */
@Injectable()
export class PublicSiteService {
  constructor(
    @InjectRepository(Client)
    private readonly clientRepository: Repository<Client>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Page)
    private readonly pageRepository: Repository<Page>,
    private readonly categoriesService: CategoriesService,
    private readonly featuresService: FeaturesService,
  ) {}

  async find(client: Client): Promise<PublicSiteDto> {
    const full = await this.clientRepository.findOneOrFail({
      where: { clientId: client.clientId },
      relations: { logoImage: true, mapImage: true },
    });
    const pages = await this.pageRepository.find({
      where: { clientId: client.clientId, status: ClientStatus.PUBLISHED },
      relations: {
        seo: { image: true },
        pageSections: { section: { image: true } },
      },
      order: {
        position: 'ASC',
        pageId: 'ASC',
        pageSections: { position: 'ASC' },
      },
    });

    return {
      status: full.status,
      isOrderingAllowed: await this.featuresService.has(
        full.companyId,
        FeatureEnum.ORDERS,
      ),
      name: full.name,
      city: full.city,
      address: full.address,
      phone: full.phone,
      instagram: full.instagram,
      workingHours: full.workingHours,
      logo: toPublicImage(full.logoImage),
      mapImage: toPublicImage(full.mapImage),
      pages: await Promise.all(
        pages.map(async (page) => ({
          title: page.title,
          slug: page.slug,
          isInMenu: page.isInMenu,
          seo: {
            title: page.seo.title,
            description: page.seo.description,
            ogTitle: page.seo.ogTitle,
            ogDescription: page.seo.ogDescription,
            image: toPublicImage(page.seo.image),
          },
          sections: await Promise.all(
            page.pageSections
              .filter((item) => item.isVisible)
              .map(({ section }) =>
                this.toPublicSection(full.companyId, section),
              ),
          ),
        })),
      ),
    };
  }

  private async toPublicSection(
    companyId: number,
    section: Section,
  ): Promise<PublicSectionDto> {
    const content = section.content ?? {};

    return {
      sectionId: section.sectionId,
      type: section.type,
      title: content.title ?? null,
      subtitle: content.subtitle ?? null,
      text: content.text ?? null,
      paragraph1: content.paragraph1 ?? null,
      paragraph2: content.paragraph2 ?? null,
      // a hidden button has no text, so the site leaves it out
      buttonText:
        content.showButton === false ? null : (content.buttonText ?? null),
      html: content.html ?? null,
      image: toPublicImage(section.image),
      faq: content.faq ?? [],
      categories:
        section.type === SectionType.CATEGORIES
          ? await this.pickedCategories(companyId, content.categoryIds)
          : [],
      products:
        section.type === SectionType.FEATURED
          ? await this.featuredProducts(companyId, content.productIds)
          : [],
    };
  }

  /** The picked categories in the picked order; a deleted one or one without products is skipped, the menu has no page for it */
  private async pickedCategories(companyId: number, categoryIds?: number[]) {
    if (!categoryIds?.length) return [];

    const categories = await this.categoriesService.findWithProducts(companyId);
    const byId = new Map(categories.map((c) => [c.categoryId, c]));

    return categoryIds.flatMap((id) => {
      const category = byId.get(id);

      if (!category) return [];

      const { categoryId, name, slug, productsCount } = category;

      return [{ categoryId, name, slug, productsCount }];
    });
  }

  /** The picked products in the picked order (a deleted or hidden one is skipped), the first products of the menu when none were picked */
  private async featuredProducts(
    companyId: number,
    productIds?: number[],
  ): Promise<PublicProductDto[]> {
    if (productIds?.length) {
      const products = await this.productRepository.find({
        where: { productId: In(productIds), companyId, isHiddenOnWeb: false },
      });
      const byId = new Map(
        products.map((product) => [product.productId, product]),
      );

      // a deleted or hidden product is skipped, so the list is made even again
      return evenFeatured(
        productIds
          .map((id) => byId.get(id))
          .filter((product): product is Product => !!product)
          .map((product) => PublicProductDto.from(product)),
      );
    }

    const products = await this.productRepository.find({
      where: { companyId, isHiddenOnWeb: false },
      order: { name: 'ASC', productId: 'ASC' },
      take: DEFAULT_FEATURED_PRODUCTS,
    });

    return evenFeatured(
      products.map((product) => PublicProductDto.from(product)),
    );
  }
}
