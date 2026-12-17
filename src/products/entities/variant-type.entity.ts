import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

/** What a variant says about a product (the size, the package), a new one is a new row */
@Entity({ name: 'variant_types' })
export class VariantType {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'variant_type_id' })
  variantTypeId: number;

  @ApiProperty({ example: 'variant' })
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @ApiProperty({ example: 'Varijante' })
  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** The order of the variants in the name of a product */
  @ApiProperty()
  @Column({ type: 'int', default: 0 })
  position: number;
}
