import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Company } from '@/companies/entities/company.entity';
import { Feature } from '@/features/entities/feature.entity';

/**
 * A feature a company bought. Switched off (not deleted, so it is known what the company had)
 * the company does not have it, nor anything that requires it
 */
@Unique('UQ_company_features', ['companyId', 'featureId'])
@Entity({ name: 'company_features' })
export class CompanyFeature {
  @PrimaryGeneratedColumn({ name: 'company_feature_id' })
  companyFeatureId: number;

  @Column({ name: 'company_id' })
  companyId: number;

  @ManyToOne(() => Company, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @Column({ name: 'feature_id' })
  featureId: number;

  @ManyToOne(() => Feature, { nullable: false })
  @JoinColumn({ name: 'feature_id' })
  feature: Feature;

  @Column({ name: 'is_enabled', default: true })
  isEnabled: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
