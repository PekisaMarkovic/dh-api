import { MigrationInterface, QueryRunner } from 'typeorm';

/** Returnable packaging: which drinks come with it, the mark on proforma items, the returns of customers */
export class CreatePackaging1766500000000 implements MigrationInterface {
  name = 'CreatePackaging1766500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "drinks" ADD COLUMN IF NOT EXISTS "has_packaging" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "proforma_items" ADD COLUMN IF NOT EXISTS "has_packaging" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "packaging_returns" (
        "packaging_return_id" SERIAL PRIMARY KEY,
        "company_id" integer NOT NULL REFERENCES "companies"("company_id"),
        "customer_id" integer NOT NULL REFERENCES "customers"("customer_id"),
        "drink_id" integer NOT NULL REFERENCES "drinks"("drink_id"),
        "quantity" integer NOT NULL,
        "created_by_id" integer NOT NULL REFERENCES "users"("user_id"),
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_packaging_returns_company" ON "packaging_returns" ("company_id", "customer_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "packaging_returns"`);
    await queryRunner.query(
      `ALTER TABLE "proforma_items" DROP COLUMN IF EXISTS "has_packaging"`,
    );
    await queryRunner.query(
      `ALTER TABLE "drinks" DROP COLUMN IF EXISTS "has_packaging"`,
    );
  }
}
