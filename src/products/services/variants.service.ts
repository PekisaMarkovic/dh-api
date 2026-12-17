import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { FeaturesService } from '@/features/services/features.service';
import { CreateVariantDto, UpdateVariantDto } from '@/products/dto/variant.dto';
import { Product } from '@/products/entities/product.entity';
import { ProductType } from '@/products/entities/product-type.entity';
import { VariantType } from '@/products/entities/variant-type.entity';
import { Variant } from '@/products/entities/variant.entity';
import { fullName, isPackage, isReturnable } from '@/products/product.name';
import { User } from '@/users/entities/user.entity';

/** The types of products a company pays for, and the variants it puts on its products */
@Injectable()
export class VariantsService {
  constructor(
    @InjectRepository(Variant)
    private readonly variantRepository: Repository<Variant>,
    @InjectRepository(VariantType)
    private readonly variantTypeRepository: Repository<VariantType>,
    @InjectRepository(ProductType)
    private readonly productTypeRepository: Repository<ProductType>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly featuresService: FeaturesService,
  ) {}

  private async splitTypes(companyId?: number | null) {
    const [all, features] = await Promise.all([
      this.productTypeRepository.find({ order: { productTypeId: 'ASC' } }),
      this.featuresService.findEnabled(companyId),
    ]);

    return {
      all,
      allowed: all.filter((type) => features.includes(type.code)),
    };
  }

  /** The types of products of the company of the user, one tab each */
  async findProductTypes(user: User) {
    return (await this.splitTypes(user.companyId)).allowed;
  }

  /** What limits a list of products to the types the company has, empty when it has all of them */
  async typeFilter(companyId: number | null | undefined, wanted?: number) {
    const { all, allowed } = await this.splitTypes(companyId);
    const ids = allowed.map((type) => type.productTypeId);

    if (wanted) return { productTypeId: ids.includes(wanted) ? wanted : -1 };

    return ids.length === all.length ? {} : { productTypeId: In(ids) };
  }

  /** The type of a new product: the wanted one, or the first of the company */
  async typeOfNew(companyId: number, wanted?: number) {
    const { allowed } = await this.splitTypes(companyId);
    const type = wanted
      ? allowed.find((t) => t.productTypeId === wanted)
      : allowed[0];

    if (!type) {
      throw new ForbiddenException(
        'This type of products is not enabled for your company.',
      );
    }

    return type.productTypeId;
  }

  /** The types of variants and the variants of the company of the user */
  async findAll(user: User) {
    const [types, variants] = await Promise.all([
      this.variantTypeRepository.find({ order: { position: 'ASC' } }),
      this.variantRepository.find({
        where: { companyId: user.companyId ?? -1 },
      }),
    ]);

    // by the number in front: 0.187L, 0.2L, ... 1L, 1.5L
    variants.sort(
      (x, y) =>
        (parseFloat(x.value) || 0) - (parseFloat(y.value) || 0) ||
        x.value.localeCompare(y.value),
    );

    return { types, variants };
  }

  /** The products of the company with the variants each of them has */
  async findProductOptions(user: User) {
    const products = await this.productRepository.find({
      where: { companyId: user.companyId ?? -1 },
      relations: { variants: true },
      order: { name: 'ASC' },
    });

    return products.map(({ productId, name, variants }) => ({
      productId,
      name,
      variantIds: variants.map((variant) => variant.variantId),
    }));
  }

  /**
   * A new variant. From the form of a product (only type and value) the existing one is given back
   * when the company already has it
   */
  async create(dto: CreateVariantDto, user: User) {
    if (!user.companyId) {
      throw new ForbiddenException('The user has no company.');
    }

    const { productIds, isReturnable: returnable, ...fields } = dto;
    const variantType = await this.variantTypeRepository.findOneBy({
      variantTypeId: fields.variantTypeId,
    });

    if (!variantType) {
      throw new BadRequestException('This type of variant does not exist.');
    }

    const values = { companyId: user.companyId, ...fields };

    if (returnable === undefined && productIds === undefined) {
      await this.variantRepository.upsert(values, [
        'companyId',
        'variantTypeId',
        'value',
      ]);

      return this.variantRepository.findOneByOrFail(values);
    }

    // creating it again would change the one that exists and its products
    await this.assertValueIsFree(values);

    return this.saveWithProducts(
      this.variantRepository.create({
        ...values,
        variantType,
        isReturnable: !!returnable,
      }),
      productIds,
    );
  }

  async update(variantId: number, dto: UpdateVariantDto, user: User) {
    const variant = await this.variantRepository.findOneBy({
      variantId,
      companyId: user.companyId ?? -1,
    });

    if (!variant) {
      throw new NotFoundException('This variant does not exist.');
    }

    const isRenamed = dto.value !== undefined && dto.value !== variant.value;

    if (isRenamed) {
      await this.assertValueIsFree({
        companyId: variant.companyId,
        variantTypeId: variant.variantTypeId,
        value: dto.value,
        variantId: Not(variantId),
      });
    }

    variant.value = dto.value ?? variant.value;
    variant.isReturnable = dto.isReturnable ?? variant.isReturnable;

    return this.saveWithProducts(variant, dto.productIds, isRenamed);
  }

  private async assertValueIsFree(
    where: Parameters<Repository<Variant>['existsBy']>[0],
  ) {
    if (await this.variantRepository.existsBy(where)) {
      throw new ConflictException('This value already exists.');
    }
  }

  /**
   * Saves a variant together with what it changes on the products: their names (only when the value
   * changes or they get or lose it) and whether their packaging is tracked. `productIds` are the
   * products that have it from now on, without them the same ones keep it.
   */
  private saveWithProducts(
    variant: Variant,
    productIds?: number[],
    isRenamed = false,
  ) {
    return this.variantRepository.manager.transaction(async (manager) => {
      // read before the variant is saved, so they still say what was returnable until now
      const products = await manager.find(Product, {
        where: { companyId: variant.companyId },
        relations: { variants: true },
      });
      const picked = productIds && new Set(productIds);

      if (
        picked &&
        [...picked].some((id) => !products.some((p) => p.productId === id))
      ) {
        throw new BadRequestException('One of the products does not exist.');
      }

      const saved = await manager.save(Variant, variant);
      const changed: Product[] = [];

      for (const product of products) {
        const has = product.variants.some(
          (v) => v.variantId === saved.variantId,
        );
        const gets = picked ? picked.has(product.productId) : has;

        if (!has && !gets) continue;

        // a product can have many variants but one package: the new one takes the place of the old
        const variants = product.variants.filter(
          (v) =>
            v.variantId !== saved.variantId &&
            !(
              gets &&
              isPackage(saved) &&
              v.variantTypeId === saved.variantTypeId
            ),
        );
        if (gets) variants.push(saved);

        if (gets !== has || isRenamed) {
          product.baseName = product.baseName ?? product.name;
          product.name = fullName(product.baseName, variants);
        }

        if (gets && picked && saved.isReturnable) {
          product.hasPackaging = true;
        } else if (isReturnable(variants) !== isReturnable(product.variants)) {
          product.hasPackaging = isReturnable(variants);
        }

        product.variants = variants;
        changed.push(product);
      }

      await manager.save(Product, changed);

      return saved;
    });
  }

  /** @throws BadRequestException if one of them is not a variant of the company */
  async findForCompany(variantIds: number[], companyId: number) {
    if (!variantIds.length) return [];

    const variants = await this.variantRepository.findBy({
      variantId: In(variantIds),
      companyId,
    });

    if (variants.length !== variantIds.length) {
      throw new BadRequestException('One of the variants does not exist.');
    }

    return variants;
  }
}
