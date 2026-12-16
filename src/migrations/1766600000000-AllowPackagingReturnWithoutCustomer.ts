import { MigrationInterface, QueryRunner } from 'typeorm';

/** Packaging can be owed without a saved customer, such a return belongs to the proforma */
export class AllowPackagingReturnWithoutCustomer1766600000000
  implements MigrationInterface
{
  name = 'AllowPackagingReturnWithoutCustomer1766600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "packaging_returns" ALTER COLUMN "customer_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_returns" ADD COLUMN IF NOT EXISTS "proforma_id" integer REFERENCES "proformas"("proforma_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "packaging_returns" WHERE "customer_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_returns" DROP COLUMN IF EXISTS "proforma_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "packaging_returns" ALTER COLUMN "customer_id" SET NOT NULL`,
    );
  }
}
