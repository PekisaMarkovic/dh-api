import { MigrationInterface, QueryRunner } from 'typeorm';

/** The document of a failed purchase import is kept in the bucket (ai-parsing/), to check why the AI failed */
export class AddPurchaseImportFile1766400000000 implements MigrationInterface {
  name = 'AddPurchaseImportFile1766400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_imports" ADD COLUMN IF NOT EXISTS "file_key" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_imports" ADD COLUMN IF NOT EXISTS "file_url" character varying(1000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_imports" DROP COLUMN IF EXISTS "file_url"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_imports" DROP COLUMN IF EXISTS "file_key"`,
    );
  }
}
