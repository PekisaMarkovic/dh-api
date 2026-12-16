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

  @Column({ name: 'customer_id' })
  customerId: number;

  @Column({ name: 'drink_id' })
  drinkId: number;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'created_by_id' })
  createdById: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
