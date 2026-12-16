import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { CompaniesService } from '@/companies/services/companies.service';
import { Drink } from '@/drinks/entities/drink.entity';
import { PackagingService } from '@/packaging/services/packaging.service';
import { User } from '@/users/entities/user.entity';

describe('PackagingService.addReturn', () => {
  const user = { userId: 7, companyId: 1 } as User;
  const dto = { customerId: 9, drinkId: 2, quantity: 5 };
  const manager = {
    findOne: jest.fn().mockResolvedValue({ customerId: 9 }),
    query: jest.fn(),
    insert: jest.fn(),
  };
  const service = new PackagingService(
    {
      manager: {
        transaction: (run: (m: typeof manager) => unknown) => run(manager),
      },
    } as unknown as Repository<Drink>,
    {} as CompaniesService,
  );

  beforeEach(() => manager.insert.mockClear());

  it('should save a return of at most what is owed', async () => {
    manager.query.mockResolvedValue([{ quantity: 5 }]);

    await service.addReturn(dto, user);

    expect(manager.insert).toHaveBeenCalledWith(expect.anything(), {
      ...dto,
      proformaId: null,
      companyId: 1,
      createdById: 7,
    });
  });

  it('should save a return of a proforma without a customer', async () => {
    manager.query.mockResolvedValue([{ quantity: 5 }]);

    await service.addReturn({ proformaId: 40, drinkId: 2, quantity: 5 }, user);

    expect(manager.query).toHaveBeenLastCalledWith(expect.any(String), [
      1,
      2,
      null,
      40,
      null,
    ]);
    expect(manager.insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ customerId: null, proformaId: 40 }),
    );
  });

  it.each([[[{ quantity: 4 }]], [[]]])(
    'should refuse more than is owed (%j)',
    async (balances) => {
      manager.query.mockResolvedValue(balances);

      await expect(service.addReturn(dto, user)).rejects.toThrow(
        BadRequestException,
      );
      expect(manager.insert).not.toHaveBeenCalled();
    },
  );
});

describe('PackagingService.findBalances', () => {
  const query = jest.fn();
  const service = new PackagingService(
    { manager: { query } } as unknown as Repository<Drink>,
    {} as CompaniesService,
  );

  it('should return the asked page of the filtered balances', async () => {
    query
      .mockResolvedValueOnce([{ quantity: 3 }])
      .mockResolvedValueOnce([{ total: 11 }]);

    const page = await service.findBalances({ companyId: 1 } as User, {
      page: 2,
      limit: 10,
      customerName: '-',
      drinkId: 2,
    });

    expect(query.mock.calls[0][1]).toEqual([1, 2, null, null, '-', 10, 10]);
    expect(page.meta).toMatchObject({ totalItems: 11, totalPages: 2 });
  });
});

describe('PackagingService.findBuyers', () => {
  const row = (customerId: number | null, proformaId: number | null) => ({
    customerId,
    proformaId,
    customerName: '-',
    drinkId: 2,
    drinkName: 'Pivo',
    drinkCode: '1',
    quantity: 3,
  });
  const query = jest
    .fn()
    .mockResolvedValue([row(9, null), row(null, 40), row(9, null)]);
  const service = new PackagingService(
    { manager: { query } } as unknown as Repository<Drink>,
    {} as CompaniesService,
  );

  it('should page the buyers, not their drinks', async () => {
    const page = await service.findBuyers({ companyId: 1 } as User, {
      page: 1,
      limit: 1,
    });

    expect(page.items).toHaveLength(1);
    expect(page.items[0].drinks).toHaveLength(2);
    expect(page.meta).toMatchObject({ totalItems: 2, totalPages: 2 });
  });
});
