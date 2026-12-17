import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { moneyTransformer } from '@/common/helpers/money.helpers';
import { Proforma } from '@/proformas/entities/proforma.entity';

/**
 * One line of a proforma. Name and price are copied from the product (the price can be
 * changed for this proforma only), so the proforma does not change when the product is edited later.
 */
@Entity({ name: 'proforma_items' })
export class ProformaItem {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'proforma_item_id' })
  proformaItemId: number;

  @ApiProperty()
  @Column({ name: 'proforma_id' })
  proformaId: number;

  @ManyToOne(() => Proforma, (proforma) => proforma.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'proforma_id' })
  proforma: Proforma;

  @ApiProperty({ nullable: true })
  @Column({ name: 'product_id', nullable: true })
  productId: number | null;

  @ApiProperty({ nullable: true, description: 'Article code of the product' })
  @Column({ length: 50, nullable: true })
  code: string | null;

  @ApiProperty()
  @Column({ length: 150 })
  name: string;

  @ApiProperty({ description: 'Price per unit' })
  @Column({
    name: 'unit_price',
    type: 'decimal',
    precision: 12,
    scale: 3,
    transformer: moneyTransformer,
  })
  unitPrice: number;

  @ApiProperty()
  @Column({ type: 'int' })
  quantity: number;

  @ApiProperty({ description: 'Discount of this line in percent, 0 - 100' })
  @Column({
    name: 'discount_percent',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
    transformer: moneyTransformer,
  })
  discountPercent: number;

  @ApiProperty({
    description: 'The product had returnable packaging when it was sold',
  })
  @Column({ name: 'has_packaging', default: false })
  hasPackaging: boolean;

  @ApiProperty({ description: 'unitPrice * quantity, minus the discount' })
  @Column({
    name: 'line_total',
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: moneyTransformer,
  })
  lineTotal: number;
}
