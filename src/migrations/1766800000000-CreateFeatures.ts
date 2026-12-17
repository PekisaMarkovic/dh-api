import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Features per company. The companies that exist keep what they have now; website and orders
 * only if they had a site (and ordering on it). clients.is_ordering_allowed stays for a rollback,
 * the app no longer reads it.
 */
export class CreateFeatures1766800000000 implements MigrationInterface {
  name = 'CreateFeatures1766800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "features" (
        "feature_id" SERIAL PRIMARY KEY,
        "code" varchar(50) NOT NULL UNIQUE,
        "is_active" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_features" (
        "company_feature_id" SERIAL PRIMARY KEY,
        "company_id" integer NOT NULL REFERENCES "companies"("company_id") ON DELETE CASCADE,
        "feature_id" integer NOT NULL REFERENCES "features"("feature_id"),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_company_features" UNIQUE ("company_id", "feature_id")
      )
    `);
    await queryRunner.query(`
      INSERT INTO "features" ("code", "is_active") VALUES
        ('warehouses', true), ('categories', true), ('drinks', true), ('proformas', true),
        ('packaging', true), ('purchaseImport', true), ('website', true), ('orders', true)
      ON CONFLICT ("code") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "company_features" ("company_id", "feature_id")
      SELECT c."company_id", f."feature_id" FROM "companies" c, "features" f
      WHERE f."code" NOT IN ('website', 'orders')
        OR EXISTS (
          SELECT 1 FROM "clients" s
          WHERE s."company_id" = c."company_id" AND s."deleted_at" IS NULL
            AND (f."code" = 'website' OR s."is_ordering_allowed")
        )
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "company_features"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "features"`);
  }
}
