import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { PurchaseImport } from '@/purchase-import/entities/purchase-import.entity';

/** One line the AI read from the document, and what the user did with it */
@Entity({ name: 'purchase_import_items' })
export class PurchaseImportItem {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'purchase_import_item_id' })
  purchaseImportItemId: number;

  @Column({ name: 'purchase_import_id' })
  purchaseImportId: number;

  @ManyToOne(() => PurchaseImport, (parsed) => parsed.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'purchase_import_id' })
  purchaseImport: PurchaseImport;

  @ApiProperty({ description: 'The name as it is written on the document' })
  @Column({ name: 'name_on_document', length: 255 })
  nameOnDocument: string;

  @ApiProperty({
    description:
      'The product the AI read without the size and the package, to check the match',
  })
  @Column({ name: 'base_name', length: 255, default: '' })
  baseName: string;

  @ApiProperty({
    description: 'The size the AI read, empty when there is none',
  })
  @Column({ length: 50, default: '' })
  size: string;

  @ApiProperty({
    description:
      'The package the AI read (PB, PET...), empty when there is none',
  })
  @Column({ length: 50, default: '' })
  package: string;

  @ApiProperty({ description: 'The quantity the AI read' })
  @Column({ type: 'int' })
  quantity: number;

  @ApiProperty({
    nullable: true,
    description: 'The product we matched by the name',
  })
  @Column({ name: 'suggested_product_id', type: 'int', nullable: true })
  suggestedProductId: number | null;

  @ApiProperty({
    nullable: true,
    description:
      'The product the user added it to, empty when the line was skipped',
  })
  @Column({ name: 'applied_product_id', type: 'int', nullable: true })
  appliedProductId: number | null;

  @ApiProperty({
    nullable: true,
    description:
      'The quantity the user added, can differ from the one the AI read',
  })
  @Column({ name: 'applied_quantity', type: 'int', nullable: true })
  appliedQuantity: number | null;
}
