import { MigrationInterface, QueryRunner } from 'typeorm';

/** The partial payments of a proforma (a helper table) */
export class CreateProformaPayments1767500000000 implements MigrationInterface {
  name = 'CreateProformaPayments1767500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "proforma_payments" (
        "proforma_payment_id" SERIAL PRIMARY KEY,
        "company_id" integer NOT NULL REFERENCES "companies"("company_id"),
        "proforma_id" integer NOT NULL REFERENCES "proformas"("proforma_id"),
        "amount" decimal(12,2) NOT NULL,
        "paid_on" date NOT NULL,
        "created_by_id" integer NOT NULL REFERENCES "users"("user_id"),
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_proforma_payments_proforma" ON "proforma_payments" ("proforma_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "proforma_payments"`);
  }
}
