import { paginate } from 'nestjs-typeorm-paginate';
import { Repository } from 'typeorm';
import { CategoriesService } from '@/categories/services/categories.service';
import { Client } from '@/clients/entities/client.entity';
import { PublicProductsService } from '@/clients/services/public-products.service';
import { ProductSort } from '@/products/dto/find-products.dto';
import { Product } from '@/products/entities/product.entity';

jest.mock('nestjs-typeorm-paginate', () => ({
  ...jest.requireActual('nestjs-typeorm-paginate'),
  paginate: jest.fn(),
}));

describe('PublicProductsService', () => {
  const client = { clientId: 'x', companyId: 4 } as Client;
  const repository = {} as Repository<Product>;
  const categoriesService = { findWithProducts: jest.fn() };
  const service = new PublicProductsService(
    repository,
    categoriesService as unknown as CategoriesService,
  );

  beforeEach(() => {
    (paginate as jest.Mock).mockReset();
    categoriesService.findWithProducts.mockReset();
  });

  it('should return only the products of the company of the client, by name', async () => {
    (paginate as jest.Mock).mockResolvedValue({ items: [], meta: {} });

    await service.findAll(client, { page: 1, limit: 10 });

    expect(paginate).toHaveBeenCalledWith(
      repository,
      { page: 1, limit: 10 },
      {
        where: { companyId: 4, isHiddenOnWeb: false },
        order: { name: 'ASC', productId: 'ASC' },
      },
    );
  });

  it.each([
    [ProductSort.PRICE_ASC, 'ASC'],
    [ProductSort.PRICE_DESC, 'DESC'],
  ])('should sort by price (%s)', async (sort, direction) => {
    (paginate as jest.Mock).mockResolvedValue({ items: [], meta: {} });

    await service.findAll(client, { page: 1, limit: 10, sort });

    const { order } = (paginate as jest.Mock).mock.calls[0][2];
    expect(Object.entries(order)).toEqual([
      ['price', direction],
      ['name', 'ASC'],
      ['productId', 'ASC'],
    ]);
  });

  it('should search the name', async () => {
    (paginate as jest.Mock).mockResolvedValue({ items: [], meta: {} });

    await service.findAll(client, { page: 1, limit: 10, search: 'fanta' });

    const where = (paginate as jest.Mock).mock.calls[0][2].where;
    expect(where).toEqual(
      expect.objectContaining({ companyId: 4, name: expect.anything() }),
    );
  });

  it('should filter by several categories (any of them) with a subquery on product_categories', async () => {
    (paginate as jest.Mock).mockResolvedValue({ items: [], meta: {} });

    await service.findAll(client, { page: 1, limit: 10, categoryIds: [3, 5] });

    const where = (paginate as jest.Mock).mock.calls[0][2].where;
    expect(where.companyId).toBe(4);
    expect(where.productId.getSql('"product_id"')).toBe(
      '"product_id" IN (SELECT "product_id" FROM "product_categories" WHERE "category_id" IN (:...categoryIds))',
    );
    expect(where.productId.objectLiteralParameters).toEqual({
      categoryIds: [3, 5],
    });
  });

  it('should return the categories with products of the company of the client, only the id, name, slug and count', async () => {
    categoriesService.findWithProducts.mockResolvedValue([
      {
        categoryId: 1,
        name: 'Pivo',
        slug: 'pivo',
        companyId: 4,
        productsCount: 12,
      },
    ]);

    const result = await service.categories(client);

    expect(categoriesService.findWithProducts).toHaveBeenCalledWith(4);
    expect(result).toEqual([
      { categoryId: 1, name: 'Pivo', slug: 'pivo', productsCount: 12 },
    ]);
  });

  it('should show only what the site needs: no warehouse, no stock numbers', async () => {
    (paginate as jest.Mock).mockResolvedValue({
      items: [
        {
          productId: 1,
          name: 'FANTA',
          price: 150,
          quantity: 24,
          warningQuantity: 5,
          criticalQuantity: 2,
          warehouseId: 9,
          companyId: 4,
          code: '352',
          image: {
            url: 'https://cdn/a.webp',
            altText: 'Fanta',
            width: 800,
            height: 600,
            key: 'secret/key',
          },
        },
        { productId: 2, name: 'COLA', price: 100, quantity: 0, image: null },
      ],
      meta: { totalPages: 1 },
    });

    const result = await service.findAll(client, { page: 1, limit: 10 });

    expect(result.items).toEqual([
      {
        productId: 1,
        name: 'FANTA',
        description: null,
        price: 150,
        inStock: true,
        image: {
          url: 'https://cdn/a.webp',
          altText: 'Fanta',
          width: 800,
          height: 600,
        },
      },
      {
        productId: 2,
        name: 'COLA',
        description: null,
        price: 100,
        inStock: false,
        image: null,
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(result.meta).toEqual({ totalPages: 1 });
  });
});
