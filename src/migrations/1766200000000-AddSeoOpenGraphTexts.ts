import { MigrationInterface, QueryRunner } from 'typeorm';

/** The title and the description of a page when it is shared, when they differ from the ones Google shows */
export class AddSeoOpenGraphTexts1766200000000 implements MigrationInterface {
  name = 'AddSeoOpenGraphTexts1766200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "seo"
        ADD COLUMN IF NOT EXISTS "og_title" varchar(70),
        ADD COLUMN IF NOT EXISTS "og_description" varchar(160)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "seo"
        DROP COLUMN IF EXISTS "og_title",
        DROP COLUMN IF EXISTS "og_description"
    `);
  }
}
