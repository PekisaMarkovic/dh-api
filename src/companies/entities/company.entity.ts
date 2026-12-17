import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AuditEntity } from '@/common/entities/audit.entity';
import { Client } from '@/clients/entities/client.entity';
import { Product } from '@/products/entities/product.entity';
import { User } from '@/users/entities/user.entity';
import { Image } from '@/storage/entities/image.entity';
import { Warehouse } from '@/warehouses/entities/warehouse.entity';

@Entity({ name: 'companies' })
@Index('IDX_companies_is_main', ['isMain'], {
  unique: true,
  where: '"is_main"',
})
export class Company extends AuditEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'company_id' })
  companyId: number;

  @ApiProperty({
    description: 'The name of the company, it is also printed on the documents',
    example: 'KNEZ BAR',
  })
  @Column({ length: 150, unique: true })
  name: string;

  @ApiProperty({ description: 'The main company, at most one' })
  @Column({ name: 'is_main', default: false })
  isMain: boolean;

  // ---- the data of the company that is printed on the documents (the proforma PDF), the name is `name` ----

  @ApiProperty({ example: 'KNEZ MIHAILOVA 22' })
  @Column({ length: 150, default: '' })
  street: string;

  @ApiProperty({ example: 'BEOGRAD' })
  @Column({ length: 100, default: '' })
  city: string;

  @ApiProperty({ description: 'Tax number (PIB)', example: '123456789' })
  @Column({ length: 20, default: '' })
  pib: string;

  @ApiProperty({
    description: 'Company registration number (matični broj)',
    example: '12345678',
  })
  @Column({ name: 'registration_number', length: 20, default: '' })
  registrationNumber: string;

  @ApiProperty({ nullable: true })
  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @ApiProperty({ description: 'Bank account', example: '160600000012345678' })
  @Column({ name: 'bank_account', length: 40, default: '' })
  bankAccount: string;

  @ApiProperty({
    nullable: true,
    description:
      'The name printed as the issuer of the proforma PDF, the name of the employee is printed when it is empty',
    example: 'Petar Petrovic',
  })
  @Column({
    name: 'invoice_name',
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  invoiceName: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'logo_image_id', type: 'int', nullable: true })
  logoImageId: number | null;

  @ApiProperty({ type: () => Image, nullable: true })
  @ManyToOne(() => Image, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'logo_image_id',
    foreignKeyConstraintName: 'FK_companies_logo_image',
  })
  logoImage?: Image | null;

  @ApiProperty({ type: () => [Warehouse] })
  @OneToMany(() => Warehouse, (warehouse) => warehouse.company)
  warehouses: Warehouse[];

  // every company creates its own products, a product belongs to exactly one company
  @ApiProperty({ type: () => [Product] })
  @OneToMany(() => Product, (product) => product.company)
  products: Product[];

  // the white label client sides (sites) of the company
  @OneToMany(() => Client, (client) => client.company)
  clients: Client[];

  @OneToMany(() => User, (user) => user.company)
  users: User[];
}
