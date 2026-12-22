import { MigrationInterface, QueryRunner } from 'typeorm';

/** What the AI read of a line (the product, the size, the package), so the user can check the match */
export class AddPurchaseItemVariants1767400000000
  implements MigrationInterface
{
  name = 'AddPurchaseItemVariants1767400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "purchase_import_items"
        ADD "base_name" character varying(255) NOT NULL DEFAULT '',
        ADD "size" character varying(50) NOT NULL DEFAULT '',
        ADD "package" character varying(50) NOT NULL DEFAULT ''
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "purchase_import_items"
        DROP COLUMN "package", DROP COLUMN "size", DROP COLUMN "base_name"
    `);
  }
}
