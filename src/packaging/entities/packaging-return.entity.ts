import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Packaging a customer brought back. What is owed = sold on proformas minus these rows */
@Entity({ name: 'packaging_returns' })
export class PackagingReturn {
  @PrimaryGeneratedColumn({ name: 'packaging_return_id' })
  packagingReturnId: number;

  @Column({ name: 'company_id' })
  companyId: number;

  @Column({ name: 'customer_id', type: 'int', nullable: true })
  customerId: number | null;

  /** Only without a customer: the proforma that owes */
  @Column({ name: 'proforma_id', type: 'int', nullable: true })
  proformaId: number | null;

  @Column({ name: 'product_id' })
  productId: number;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'created_by_id' })
  createdById: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
