import {
  Column,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Category } from '@/categories/entities/category.entity';
import { AuditEntity } from '@/common/entities/audit.entity';
import { Company } from '@/companies/entities/company.entity';
import { Image } from '@/storage/entities/image.entity';
import { Warehouse } from '@/warehouses/entities/warehouse.entity';

/** The most characters of the description of a drink */
export const DRINK_DESCRIPTION_MAX = 150;

// company_id is denormalized from the warehouse so drinks can be searched per company without a join
@Index(['companyId', 'name'])
// the article code is unique inside a company, a deleted drink gives its code free again
@Index(['companyId', 'code'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Entity({ name: 'drinks' })
export class Drink extends AuditEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'drink_id' })
  drinkId: number;

  @ApiProperty()
  @Column({ length: 150 })
  name: string;

  @ApiProperty({
    nullable: true,
    type: String,
    description: `A short description for the site (the detail of the drink), at most ${DRINK_DESCRIPTION_MAX} characters`,
  })
  @Column({ type: 'varchar', length: DRINK_DESCRIPTION_MAX, nullable: true })
  description: string | null;

  @ApiProperty({
    description: 'Article code (sifra artikla)',
    example: '352',
  })
  @Column({ length: 50, nullable: true })
  code: string;

  @ApiProperty({ description: 'Price per unit' })
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 3,
    transformer: {
      to: (value: number) => value,
      from: (value: string | null) => (value === null ? null : Number(value)),
    },
  })
  price: number;

  @ApiProperty({
    description: 'The customer has to bring its packaging back, one per unit',
  })
  @Column({ name: 'has_packaging', default: false })
  hasPackaging: boolean;

  @ApiProperty({ description: 'Units in stock' })
  @Column({ type: 'int', default: 0 })
  quantity: number;

  @ApiProperty({
    description:
      'Warning: when the quantity falls below this number the drink is orange (0 = no warning)',
  })
  @Column({ name: 'warning_quantity', type: 'int', default: 0 })
  warningQuantity: number;

  @ApiProperty({
    description:
      'Critical: when the quantity falls below this number the drink has to be bought again, it is red (0 = off)',
  })
  @Column({ name: 'critical_quantity', type: 'int', default: 0 })
  criticalQuantity: number;

  @ApiProperty({
    description: 'True: the drink is not shown (or ordered) on the site',
  })
  @Column({ name: 'is_hidden_on_web', default: false })
  isHiddenOnWeb: boolean;

  @ApiProperty({ nullable: true, type: Number })
  @Column({ name: 'image_id', type: 'int', nullable: true })
  imageId: number | null;

  @ApiProperty({
    nullable: true,
    type: () => Image,
    description:
      'The image (WebP, at most 1200x1200) with its public `url`, null = no image',
  })
  @OneToOne(() => Image, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'image_id' })
  image: Image | null;

  @ApiProperty()
  @Column({ name: 'warehouse_id' })
  warehouseId: number;

  @ApiProperty({ type: () => Warehouse })
  @ManyToOne(() => Warehouse, (warehouse) => warehouse.drinks, {
    nullable: false,
  })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: Warehouse;

  @ApiProperty()
  @Column({ name: 'company_id' })
  companyId: number;

  @ManyToOne(() => Company, (company) => company.drinks, { nullable: false })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @ApiProperty({
    type: () => [Category],
    required: false,
    description:
      'The categories of the drink (loaded by the lists and the detail)',
  })
  // drink_categories: one row per drink and category, removed with the drink or the category
  @ManyToMany(() => Category)
  // the names are the same as in the migration CreateDrinkCategories, so synchronize changes nothing
  @JoinTable({
    name: 'drink_categories',
    joinColumn: {
      name: 'drink_id',
      referencedColumnName: 'drinkId',
      foreignKeyConstraintName: 'FK_drink_categories_drink',
    },
    inverseJoinColumn: {
      name: 'category_id',
      referencedColumnName: 'categoryId',
      foreignKeyConstraintName: 'FK_drink_categories_category',
    },
  })
  categories?: Category[];
}
