import { MigrationInterface, QueryRunner } from 'typeorm';

/** The main company (the owner of the product), at most one; it is set directly in the database */
export class AddCompanyIsMain1767200000000 implements MigrationInterface {
  name = 'AddCompanyIsMain1767200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "is_main" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_companies_is_main" ON "companies" ("is_main") WHERE "is_main"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_companies_is_main"`);
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "is_main"`,
    );
  }
}
