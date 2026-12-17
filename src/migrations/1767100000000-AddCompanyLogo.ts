import { MigrationInterface, QueryRunner } from 'typeorm';

/** An optional logo of a company */
export class AddCompanyLogo1767100000000 implements MigrationInterface {
  name = 'AddCompanyLogo1767100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "logo_image_id" integer`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_companies_logo_image') THEN
          ALTER TABLE "companies" ADD CONSTRAINT "FK_companies_logo_image"
            FOREIGN KEY ("logo_image_id") REFERENCES "images"("image_id") ON DELETE SET NULL;
        END IF;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP CONSTRAINT IF EXISTS "FK_companies_logo_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "logo_image_id"`,
    );
  }
}
