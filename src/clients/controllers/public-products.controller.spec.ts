import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PublicProductsController } from '@/clients/controllers/public-products.controller';
import { ClientAccessGuard } from '@/clients/guards/client-access.guard';
import { PublicProductsService } from '@/clients/services/public-products.service';
import { isPublic } from '@/common/testing/controller.helpers';
import { Client } from '@/clients/entities/client.entity';

describe('PublicProductsController', () => {
  const service = { findAll: jest.fn().mockReturnValue('page') };
  const controller = new PublicProductsController(
    service as unknown as PublicProductsService,
  );

  it('should skip the login (JWT) but ask for the access key of a client', () => {
    expect(isPublic(PublicProductsController)).toBe(true);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, PublicProductsController),
    ).toContain(ClientAccessGuard);
  });

  it('should list the products of the client', () => {
    const client = { companyId: 1 } as Client;
    const query = { page: 2, limit: 10 };

    expect(controller.findAll(client, query)).toBe(
      service.findAll(client, query),
    );
    expect(service.findAll).toHaveBeenCalledWith(client, query);
  });
});
