import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FeatureEnum } from '@/features/feature.enum';

/** The catalog of what can be bought, a new feature is added by a migration */
@Entity({ name: 'features' })
export class Feature {
  @PrimaryGeneratedColumn({ name: 'feature_id' })
  featureId: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: FeatureEnum;

  /** False: switched off for every company. A new feature is off until it is switched on */
  @Column({ name: 'is_active', default: false })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
