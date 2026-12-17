import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '@/users/entities/user.entity';

export enum NotificationType {
  ORDER_NEW = 'order_new',
  ORDER_CANCELLED = 'order_cancelled',
  // the morning overview of the low stock (the same as the email at 8:00)
  STOCK_LOW = 'stock_low',
  // a proforma took a product below its warning or critical quantity
  STOCK_WARNING = 'stock_warning',
  STOCK_CRITICAL = 'stock_critical',
  PROFORMA_UNPAID = 'proforma_unpaid',
  // the AI read a purchase document / could not read it (only the one who uploaded it)
  PURCHASE_PARSED = 'purchase_parsed',
  PURCHASE_FAILED = 'purchase_failed',
  // the products of a purchase document were added to the stock
  PURCHASE_APPLIED = 'purchase_applied',
}

/** One notification of one user (every employee of the company gets their own row, so each one reads it on their own) */
@Entity({ name: 'notifications' })
@Index(['userId', 'createdAt'])
export class Notification {
  @ApiProperty()
  @PrimaryGeneratedColumn({ name: 'notification_id' })
  notificationId: number;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @ApiProperty()
  @Column({ name: 'company_id' })
  companyId: number;

  @ApiProperty({ enum: NotificationType })
  @Column({ type: 'varchar', length: 30 })
  type: NotificationType;

  @ApiProperty({
    nullable: true,
    description: 'The order, product or proforma it is about',
  })
  @Column({ name: 'entity_id', type: 'int', nullable: true })
  entityId: number | null;

  @ApiProperty({
    description:
      'What the dashboard shows (name, total...), it is translated there',
  })
  @Column({ type: 'jsonb', default: {} })
  data: Record<string, unknown>;

  @ApiProperty({ nullable: true })
  @Column({ name: 'read_at', type: 'timestamp', nullable: true })
  readAt: Date | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
