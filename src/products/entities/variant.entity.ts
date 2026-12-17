import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { VariantType } from '@/products/entities/variant-type.entity';

/** A value the company puts on its products (0.33L, PB, 19G), written once and shared by them */
@Unique('UQ_variants_value', ['companyId', 'variantTypeId', 'value'])
@Entity({ name: 'variants' })
export class Variant {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'variant_id' })
  variantId: number;

  @ApiProperty()
  @Column({ name: 'company_id' })
  companyId: number;

  @ApiProperty()
  @Column({ name: 'variant_type_id' })
  variantTypeId: number;

  @ApiProperty({ type: () => VariantType })
  @ManyToOne(() => VariantType, { nullable: false, eager: true })
  @JoinColumn({ name: 'variant_type_id' })
  variantType: VariantType;

  @ApiProperty({ example: '0.33L' })
  @Column({ type: 'varchar', length: 50 })
  value: string;

  /** A returnable package: a product with it is tracked under the returnable packaging */
  @ApiProperty()
  @Column({ name: 'is_returnable', default: false })
  isReturnable: boolean;
}
