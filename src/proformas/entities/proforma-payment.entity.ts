import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { moneyTransformer } from '@/common/helpers/money.helpers';

/** A part of a proforma the buyer brought. Only a helper to follow the payments, the proforma itself is not changed by it */
@Entity({ name: 'proforma_payments' })
export class ProformaPayment {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'proforma_payment_id' })
  proformaPaymentId: number;

  @Column({ name: 'company_id' })
  companyId: number;

  @ApiProperty()
  @Column({ name: 'proforma_id' })
  proformaId: number;

  @ApiProperty({ description: 'With VAT, like the total to pay' })
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: moneyTransformer,
  })
  amount: number;

  @ApiProperty({ example: '2026-12-22', description: 'The day it was brought' })
  @Column({ name: 'paid_on', type: 'date' })
  paidOn: string;

  @Column({ name: 'created_by_id' })
  createdById: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
