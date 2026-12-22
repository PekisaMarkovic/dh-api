import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { CompaniesService } from '@/companies/services/companies.service';
import { vatSummary } from '@/common/helpers/money.helpers';
import { ProformaItem } from '@/proformas/entities/proforma-item.entity';
import { ProformaPayment } from '@/proformas/entities/proforma-payment.entity';
import { Proforma } from '@/proformas/entities/proforma.entity';
import { ProformaStatusEnums } from '@/proformas/enums/proforma-status.enum';
import { CreateProformaPaymentDto } from '@/proformas/dto/proforma.dto';
import { User } from '@/users/entities/user.entity';

const totalCents = (items: ProformaItem[]) =>
  Math.round(
    vatSummary(items.map((item) => item.lineTotal)).totalWithVat * 100,
  );

/** The partial payments of a proforma, only a helper to follow how much of it is paid */
@Injectable()
export class ProformaPaymentsService {
  constructor(
    @InjectRepository(Proforma)
    private readonly proformaRepository: Repository<Proforma>,
    @InjectRepository(ProformaPayment)
    private readonly paymentRepository: Repository<ProformaPayment>,
    private readonly companiesService: CompaniesService,
  ) {}

  /** What the buyer brought so far, newest first */
  async findAll(proformaId: number, user: User) {
    const proforma = await this.proformaRepository.findOne({
      where: { proformaId },
      relations: ['items'],
    });

    if (!proforma) {
      throw new NotFoundException('Proforma not found');
    }

    this.companiesService.assertCanAccess(user, proforma.companyId);

    const paidCents = await this.sumCents(this.paymentRepository.manager, [
      proformaId,
    ]);
    const payments = await this.paymentRepository.find({
      where: { proformaId },
      order: { paidOn: 'DESC', proformaPaymentId: 'DESC' },
    });

    return {
      total: totalCents(proforma.items) / 100,
      paidAmount: (paidCents.get(proformaId) ?? 0) / 100,
      payments,
    };
  }

  /**
   * Notes a part of the payment. When the whole amount is brought the proforma is marked as paid
   * (the same as ProformasService.markPaid). Nothing else changes.
   * @throws BadRequestException if it is more than what is left to pay
   * @throws ConflictException if the proforma is not active
   */
  async create(proformaId: number, dto: CreateProformaPaymentDto, user: User) {
    await this.paymentRepository.manager.transaction(async (manager) => {
      // locked, so two payments at the same time can not go over the total
      const proforma = await manager.findOne(Proforma, {
        where: { proformaId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!proforma) {
        throw new NotFoundException('Proforma not found');
      }

      this.companiesService.assertCanAccess(user, proforma.companyId);

      if (proforma.status !== ProformaStatusEnums.ACTIVE) {
        throw new ConflictException(`Proforma is already ${proforma.status}`);
      }

      const items = await manager.find(ProformaItem, { where: { proformaId } });
      const total = totalCents(items);
      const amount = Math.round(dto.amount * 100);
      const paid =
        (await this.sumCents(manager, [proformaId])).get(proformaId) ?? 0;

      if (paid + amount > total) {
        throw new BadRequestException('It is more than what is left to pay');
      }

      await manager.save(
        manager.create(ProformaPayment, {
          companyId: proforma.companyId,
          proformaId,
          amount: dto.amount,
          paidOn: dto.paidOn,
          createdById: user.userId,
        }),
      );

      if (paid + amount === total) {
        await manager.update(
          Proforma,
          { proformaId },
          {
            status: ProformaStatusEnums.PAID,
            paidAt: new Date(),
            paidById: user.userId,
          },
        );
      }
    });

    return this.findAll(proformaId, user);
  }

  /**
   * Deletes a payment (a mistake is not edited, the payment is deleted and added again).
   * A paid proforma that is no longer paid in full is active again.
   * @throws NotFoundException if the proforma or the payment is missing
   */
  async remove(proformaId: number, proformaPaymentId: number, user: User) {
    await this.paymentRepository.manager.transaction(async (manager) => {
      const proforma = await manager.findOne(Proforma, {
        where: { proformaId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!proforma) {
        throw new NotFoundException('Proforma not found');
      }

      this.companiesService.assertCanAccess(user, proforma.companyId);

      const { affected } = await manager.delete(ProformaPayment, {
        proformaPaymentId,
        proformaId,
      });

      if (!affected) {
        throw new NotFoundException('Payment not found');
      }

      if (proforma.status !== ProformaStatusEnums.PAID) return;

      const items = await manager.find(ProformaItem, { where: { proformaId } });
      const paid =
        (await this.sumCents(manager, [proformaId])).get(proformaId) ?? 0;

      if (paid < totalCents(items)) {
        await manager.update(
          Proforma,
          { proformaId },
          {
            status: ProformaStatusEnums.ACTIVE,
            paidAt: null,
            paidById: null,
          },
        );
      }
    });

    return this.findAll(proformaId, user);
  }

  /** The sum of the payments in cents per proforma (a proforma without payments is not in the map) */
  async sumCents(manager: EntityManager, proformaIds: number[]) {
    if (!proformaIds.length) return new Map<number, number>();

    const rows = await manager
      .createQueryBuilder(ProformaPayment, 'payment')
      .select('payment.proformaId', 'proformaId')
      .addSelect('SUM(payment.amount)', 'sum')
      .where('payment.proformaId IN (:...proformaIds)', { proformaIds })
      .groupBy('payment.proformaId')
      .getRawMany<{ proformaId: number; sum: string }>();

    return new Map(
      rows.map((row) => [row.proformaId, Math.round(Number(row.sum) * 100)]),
    );
  }
}
