import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CompaniesService } from '@/companies/services/companies.service';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaPayment } from '@/proformas/entities/proforma-payment.entity';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { ProformaPaymentsService } from '@/proformas/services/proforma-payments.service';
import { User } from '@/users/entities/user.entity';

describe('ProformaPaymentsService', () => {
  let service: ProformaPaymentsService;
  let manager: Record<string, jest.Mock>;
  let proformaRepository: { findOne: jest.Mock };
  // what the sum query returns, [] = nothing was paid
  let paymentSums: { proformaId: number; sum: string }[];

  const user = { userId: 7, companyId: 1 } as unknown as User;
  // the items add up to 9154.00 with VAT
  const items = [{ lineTotal: 5184 }, { lineTotal: 3970 }];
  const active = {
    proformaId: 40,
    companyId: 1,
    status: ProformaStatusEnums.ACTIVE,
  };
  const pay = (amount: number) =>
    service.create(40, { amount, paidOn: '2026-12-22' }, user);

  beforeEach(async () => {
    paymentSums = [];
    const query: Record<string, jest.Mock> = {};

    ['select', 'addSelect', 'where', 'groupBy'].forEach((name) => {
      query[name] = jest.fn(() => query);
    });
    query.getRawMany = jest.fn(() => Promise.resolve(paymentSums));

    manager = {
      findOne: jest.fn().mockResolvedValue(active),
      find: jest.fn().mockResolvedValue(items),
      create: jest.fn((_entity: unknown, data: unknown) => data),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(() => query),
      transaction: jest.fn((callback: (m: unknown) => unknown) =>
        callback(manager),
      ),
    };
    proformaRepository = {
      findOne: jest.fn().mockResolvedValue({ ...active, items }),
    };

    const module = await Test.createTestingModule({
      providers: [
        ProformaPaymentsService,
        { provide: getRepositoryToken(Proforma), useValue: proformaRepository },
        {
          provide: getRepositoryToken(ProformaPayment),
          useValue: { manager, find: jest.fn().mockResolvedValue([]) },
        },
        { provide: CompaniesService, useValue: { assertCanAccess: jest.fn() } },
      ],
    }).compile();

    service = module.get(ProformaPaymentsService);
  });

  describe('findAll', () => {
    it('should return the total, what is paid and the payments', async () => {
      paymentSums = [{ proformaId: 40, sum: '6000.00' }];

      await expect(service.findAll(40, user)).resolves.toEqual({
        total: 9154,
        paidAmount: 6000,
        payments: [],
      });
    });

    it('should throw NotFoundException for a missing proforma', async () => {
      proformaRepository.findOne.mockResolvedValue(null);

      await expect(service.findAll(40, user)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('should note a part and leave the proforma active', async () => {
      await pay(3000);

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          proformaId: 40,
          amount: 3000,
          createdById: 7,
        }),
      );
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('should mark the proforma as paid when the last part is brought', async () => {
      paymentSums = [{ proformaId: 40, sum: '6000.00' }];

      await pay(3154);

      expect(manager.update).toHaveBeenCalledWith(
        Proforma,
        { proformaId: 40 },
        expect.objectContaining({
          status: ProformaStatusEnums.PAID,
          paidById: 7,
        }),
      );
    });

    it('should refuse more than what is left to pay', async () => {
      paymentSums = [{ proformaId: 40, sum: '6000.00' }];

      await expect(pay(3154.01)).rejects.toThrow(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('should refuse a proforma that is not active', async () => {
      manager.findOne.mockResolvedValue({
        ...active,
        status: ProformaStatusEnums.PAID,
      });

      await expect(pay(100)).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('should make a paid proforma active when it is no longer paid in full', async () => {
      manager.findOne.mockResolvedValue({
        ...active,
        status: ProformaStatusEnums.PAID,
      });
      paymentSums = [{ proformaId: 40, sum: '5000.00' }];

      await service.remove(40, 3, user);

      expect(manager.delete).toHaveBeenCalledWith(ProformaPayment, {
        proformaPaymentId: 3,
        proformaId: 40,
      });
      expect(manager.update).toHaveBeenCalledWith(
        Proforma,
        { proformaId: 40 },
        { status: ProformaStatusEnums.ACTIVE, paidAt: null, paidById: null },
      );
    });

    it('should leave an active proforma as it is', async () => {
      await service.remove(40, 3, user);

      expect(manager.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the payment is missing', async () => {
      manager.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove(40, 3, user)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
