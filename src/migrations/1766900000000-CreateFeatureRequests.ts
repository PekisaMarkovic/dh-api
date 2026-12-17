import { MigrationInterface, QueryRunner } from 'typeorm';

/** The requests of companies for a feature they do not have */
export class CreateFeatureRequests1766900000000 implements MigrationInterface {
  name = 'CreateFeatureRequests1766900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "feature_requests" (
        "feature_request_id" SERIAL PRIMARY KEY,
        "company_id" integer NOT NULL REFERENCES "companies"("company_id") ON DELETE CASCADE,
        "feature_id" integer NOT NULL REFERENCES "features"("feature_id"),
        "user_id" integer NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_feature_requests" UNIQUE ("company_id", "feature_id")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "feature_requests"`);
  }
}
