import { paginate } from 'nestjs-typeorm-paginate';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Raw, Repository } from 'typeorm';
import { inCategories } from '@/categories/category.filter';
import { CategoriesService } from '@/categories/services/categories.service';
import { User } from '@/users/entities/user.entity';
import { Product } from '@/products/entities/product.entity';
import { CompaniesService } from '@/companies/services/companies.service';
import { WarehousesService } from '@/warehouses/services/warehouses.service';
import { CreateProductDto, UpdateProductDto } from '@/products/dto/product.dto';
import {
  ProductStockLevel,
  FindProductsDto,
} from '@/products/dto/find-products.dto';
import { fullName, isReturnable } from '@/products/product.name';
import { VariantsService } from '@/products/services/variants.service';
import { dashboardProductOrder } from '@/products/product.order';
import { toLikePattern } from '@/common/helpers';
import { StorageService } from '@/storage/services/storage.service';
import { ImagesService } from '@/storage/services/images.service';
import { ImageOptimizerService } from '@/storage/services/image-optimizer.service';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly warehousesService: WarehousesService,
    private readonly companiesService: CompaniesService,
    private readonly storageService: StorageService,
    private readonly imagesService: ImagesService,
    private readonly imageOptimizer: ImageOptimizerService,
    private readonly categoriesService: CategoriesService,
    private readonly variantsService: VariantsService,
  ) {}

  async findAll(user: User, query: FindProductsDto) {
    const { warehouseId } = query;

    if (warehouseId) {
      // checks the warehouse belongs to the user's company
      await this.warehousesService.findOne(warehouseId, user);
    }

    const base = {
      ...(warehouseId ? { warehouseId } : { companyId: user.companyId ?? -1 }),
      ...this.stockLevelWhere(query.stockLevel),
      ...(await this.variantsService.typeFilter(
        user.companyId,
        query.productTypeId,
      )),
      ...(query.categoryIds?.length
        ? { productId: inCategories(query.categoryIds) }
        : {}),
    };
    const pattern = toLikePattern(query.search);

    const page = await paginate(this.productRepository, query, {
      // name OR code
      where: pattern
        ? [
            { ...base, name: ILike(pattern) },
            { ...base, code: ILike(pattern) },
          ]
        : base,
      order: dashboardProductOrder(query.sort),
      relations: { categories: true, variants: true },
    });

    return page;
  }

  /**
   * The same levels as the dashboard shows: below zero is always red,
   * a level of 0 means that level is off.
   */
  private stockLevelWhere(level?: ProductStockLevel) {
    switch (level) {
      case ProductStockLevel.CRITICAL:
        return {
          quantity: Raw(
            (q) =>
              `(${q} < 0 OR ("critical_quantity" > 0 AND ${q} < "critical_quantity"))`,
          ),
        };
      case ProductStockLevel.WARNING:
        return {
          quantity: Raw(
            (q) =>
              `(${q} >= 0 AND "warning_quantity" > 0 AND ${q} < "warning_quantity" AND ("critical_quantity" = 0 OR ${q} >= "critical_quantity"))`,
          ),
        };
      default:
        return {};
    }
  }

  async findOne(productId: number, user?: User) {
    const product = await this.productRepository.findOne({
      where: { productId },
      relations: { categories: true, variants: true },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (user) {
      this.companiesService.assertCanAccess(user, product.companyId);
    }

    return product;
  }

  /** The first article code (1, 2, 3...) that no product of the company uses yet */
  async nextCode(warehouseId: number, user: User) {
    const warehouse = await this.warehousesService.findOne(warehouseId, user);
    const rows = await this.productRepository
      .createQueryBuilder('p')
      .select('p.code', 'code')
      .where('p.companyId = :companyId', { companyId: warehouse.companyId })
      .andWhere("p.code ~ '^[0-9]{1,9}$'")
      .getRawMany<{ code: string }>();

    const used = new Set(rows.map((row) => Number(row.code)));
    let next = 1;
    while (used.has(next)) next++;

    return { code: String(next) };
  }

  async create(dto: CreateProductDto, user: User) {
    // throws NotFound / Forbidden if the warehouse is missing or not yours
    const warehouse = await this.warehousesService.findOne(
      dto.warehouseId,
      user,
    );

    await this.assertCodeIsFree(dto.code, warehouse.companyId);
    this.assertLevels(dto.warningQuantity ?? 0, dto.criticalQuantity ?? 0);

    const { categoryIds, variantIds, productTypeId, name, ...fields } = dto;
    const variants = await this.variantsService.findForCompany(
      variantIds ?? [],
      warehouse.companyId,
    );
    const categories = await this.categoriesService.findForCompany(
      categoryIds ?? [],
      warehouse.companyId,
    );

    return this.productRepository.save(
      this.productRepository.create({
        ...fields,
        name: fullName(name, variants),
        baseName: name,
        variants,
        hasPackaging: isReturnable(variants),
        productTypeId: await this.variantsService.typeOfNew(
          warehouse.companyId,
          productTypeId,
        ),
        companyId: warehouse.companyId,
        categories,
      }),
    );
  }

  async update(productId: number, dto: UpdateProductDto, user: User) {
    const product = await this.findOne(productId, user);

    if (dto.code !== undefined && dto.code !== product.code) {
      await this.assertCodeIsFree(dto.code, product.companyId);
    }

    this.assertLevels(
      dto.warningQuantity ?? product.warningQuantity,
      dto.criticalQuantity ?? product.criticalQuantity,
    );

    const { categoryIds, variantIds, productTypeId, name, ...fields } = dto;

    if (productTypeId !== undefined) {
      product.productTypeId = await this.variantsService.typeOfNew(
        product.companyId,
        productTypeId,
      );
    }

    if (name !== undefined || variantIds !== undefined) {
      await this.rename(product, name, variantIds);
    }

    // not sent: the categories stay as they are
    if (categoryIds !== undefined) {
      product.categories = await this.categoriesService.findForCompany(
        categoryIds,
        product.companyId,
      );
    }

    Object.assign(product, fields);

    return this.productRepository.save(product);
  }

  /**
   * The name is put together again only when its base or the variants change, so a name
   * that was written by hand ("FANTA 0.25 PB") stays until then
   */
  private async rename(product: Product, name?: string, ids?: number[]) {
    const old = product.variants ?? [];
    const oldBase = product.baseName ?? product.name;
    const variants =
      ids === undefined
        ? old
        : await this.variantsService.findForCompany(ids, product.companyId);
    const base = name ?? oldBase;
    const isSame =
      base === oldBase &&
      variants.length === old.length &&
      variants.every((v) => old.some((o) => o.variantId === v.variantId));

    if (!isSame) {
      product.name = fullName(base, variants);
    }

    // only when PB is put on or taken off: a product tracked by hand stays tracked
    if (isReturnable(variants) !== isReturnable(old)) {
      product.hasPackaging = isReturnable(variants);
    }

    product.baseName = base;
    product.variants = variants;
  }

  /**
   * Saves the image of a product as a WebP (at most 1200x1200) in
   * `<production|local>/company-<name>-<id>/products/<productId>/<time>.webp` and as a row of `images`,
   * the old image is deleted. Every upload has a new name so the browser and the CDN never show the old one.
   */
  async setImage(
    productId: number,
    file: Express.Multer.File,
    user: User,
    altText?: string,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('The image is missing.');
    }

    const product = await this.findOne(productId, user);
    const optimized = await this.imageOptimizer.toWebp(file.buffer);
    const company = await this.companiesService.findOne(product.companyId);
    const old = product.image;

    const image = await this.imagesService.create({
      companyId: product.companyId,
      folder: this.storageService.productFolder(company, productId),
      image: optimized,
      altText: altText || product.name,
    });

    try {
      await this.productRepository.update(
        { productId },
        { imageId: image.imageId },
      );
    } catch (error) {
      await this.imagesService.remove(image);
      throw error;
    }

    if (old) {
      await this.imagesService.remove(old);
    }

    product.imageId = image.imageId;
    product.image = image;

    return product;
  }

  async removeImage(productId: number, user: User) {
    const product = await this.findOne(productId, user);

    if (product.image) {
      await this.productRepository.update({ productId }, { imageId: null });
      await this.imagesService.remove(product.image);
      product.imageId = null;
      product.image = null;
    }

    return product;
  }

  /**
   * The red level (has to be bought again) has to be lower than the orange one (warning),
   * the product gets orange first and red later. A level of 0 means it is off.
   * @throws BadRequestException if it is not lower
   */
  private assertLevels(warningQuantity: number, criticalQuantity: number) {
    if (criticalQuantity > 0 && criticalQuantity >= warningQuantity) {
      throw new BadRequestException(
        'The quantity for "has to be bought again" has to be lower than the quantity for the warning.',
      );
    }
  }

  /**
   * The article code has to be unique inside the company
   * @throws ConflictException if another product already has the code
   */
  private async assertCodeIsFree(code: string, companyId: number) {
    const exists = await this.productRepository.exists({
      where: { code, companyId },
    });

    if (exists) {
      throw new ConflictException(
        'A product with this article code already exists.',
      );
    }
  }

  async remove(productId: number, user: User) {
    await this.findOne(productId, user);
    await this.productRepository.softDelete({ productId });

    return true;
  }
}
