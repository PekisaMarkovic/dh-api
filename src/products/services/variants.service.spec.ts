import { BadRequestException, ConflictException } from '@nestjs/common';
import { Product } from '@/products/entities/product.entity';
import { Variant } from '@/products/entities/variant.entity';
import { VariantsService } from '@/products/services/variants.service';
import { User } from '@/users/entities/user.entity';

const user = { companyId: 1 } as User;
const variant = (variantId: number, value: string, isReturnable = false) =>
  ({
    variantId,
    value,
    isReturnable,
    companyId: 1,
    variantTypeId: 2,
    variantType: { position: 2, code: 'package' },
  }) as Variant;

describe('VariantsService update', () => {
  const lim = variant(1, 'LIM');
  let pb: Variant;
  let products: Product[];
  let service: VariantsService;
  let manager: { find: jest.Mock; save: jest.Mock };
  let repository: { findOneBy: jest.Mock; existsBy: jest.Mock };

  const product = (productId: number, name: string, variants: Variant[]) =>
    ({
      productId,
      name,
      baseName: 'COLA',
      variants,
      hasPackaging: variants.some((v) => v.isReturnable),
    }) as Product;

  beforeEach(() => {
    pb = variant(2, 'PB', true);
    products = [product(1, 'COLA PB', [pb]), product(2, 'COLA LIM', [lim])];
    manager = {
      find: jest.fn(async () => products),
      save: jest.fn(async (_, value) => value),
    };
    repository = {
      findOneBy: jest.fn(async () => ({ ...pb })),
      existsBy: jest.fn(async () => false),
    };
    service = new VariantsService(
      {
        ...repository,
        manager: { transaction: (run) => run(manager) },
      } as never,
      null,
      null,
      null,
      null,
    );
  });

  it('should move the package and its tracking to the picked products', async () => {
    await service.update(2, { productIds: [2] }, user);

    expect(products[0]).toMatchObject({ name: 'COLA', hasPackaging: false });
    expect(products[1]).toMatchObject({ name: 'COLA PB', hasPackaging: true });
  });

  it('should stop the tracking and keep the names when it is not returnable any more', async () => {
    products[0].name = 'COLA 0.25 PB';

    await service.update(2, { isReturnable: false }, user);

    expect(products[0]).toMatchObject({
      name: 'COLA 0.25 PB',
      hasPackaging: false,
    });
  });

  it('should move a value that is not returnable without tracking anything', async () => {
    pb.isReturnable = false;
    products[0].hasPackaging = false;

    await service.update(2, { productIds: [2] }, user);

    expect(products[0].name).toBe('COLA');
    expect(products[1]).toMatchObject({ name: 'COLA PB', hasPackaging: false });
  });

  it('should add a variant next to the ones a product has', async () => {
    const plain = (variantId: number, value: string) =>
      ({
        ...variant(variantId, value),
        variantTypeId: 1,
        variantType: { position: 1, code: 'variant' },
      }) as Variant;
    products = [product(1, 'COLA 0.33L', [plain(3, '0.33L')])];
    repository.findOneBy.mockResolvedValue(plain(4, 'PLASTIKA'));

    await service.update(4, { productIds: [1] }, user);

    expect(products[0].name).toBe('COLA 0.33L PLASTIKA');
  });

  it('should rename the products that have it', async () => {
    await service.update(2, { value: 'STAKLO' }, user);

    expect(products[0].name).toBe('COLA STAKLO');
    expect(products[1].name).toBe('COLA LIM');
  });

  it('should reject a value that exists and a product of someone else', async () => {
    await expect(service.update(2, { productIds: [9] }, user)).rejects.toThrow(
      BadRequestException,
    );

    repository.existsBy.mockResolvedValue(true);
    await expect(service.update(2, { value: 'LIM' }, user)).rejects.toThrow(
      ConflictException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });
});
