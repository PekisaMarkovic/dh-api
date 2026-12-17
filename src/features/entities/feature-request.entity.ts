import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/** A company asked for a feature, it is given by hand (DH/scr/feature.py), which removes the request */
@Unique('UQ_feature_requests', ['companyId', 'featureId'])
@Entity({ name: 'feature_requests' })
export class FeatureRequest {
  @PrimaryGeneratedColumn({ name: 'feature_request_id' })
  featureRequestId: number;

  @Column({ name: 'company_id' })
  companyId: number;

  @Column({ name: 'feature_id' })
  featureId: number;

  /** Who asked */
  @Column({ name: 'user_id' })
  userId: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
