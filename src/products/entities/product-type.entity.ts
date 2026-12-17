import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { FeatureEnum } from '@/features/feature.enum';

/** A kind of products (drinks, later food, clothing...), each one is a paid feature with its own tab */
@Entity({ name: 'product_types' })
export class ProductType {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'product_type_id' })
  productTypeId: number;

  @ApiProperty({ description: 'The same as the code of its feature' })
  @Column({ type: 'varchar', length: 50, unique: true })
  code: FeatureEnum;

  @ApiProperty({ example: 'Pića' })
  @Column({ type: 'varchar', length: 100 })
  name: string;
}
