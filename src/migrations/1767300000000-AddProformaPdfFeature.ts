import { MigrationInterface, QueryRunner } from 'typeorm';

/** The PDF of a proforma becomes a feature of its own; who has proformas keeps the PDF */
export class AddProformaPdfFeature1767300000000 implements MigrationInterface {
  name = 'AddProformaPdfFeature1767300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "features" ("code", "is_active") VALUES ('proformaPdf', true)
      ON CONFLICT ("code") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "company_features" ("company_id", "feature_id")
      SELECT cf."company_id", pdf."feature_id"
      FROM "company_features" cf
      JOIN "features" p ON p."feature_id" = cf."feature_id" AND p."code" = 'proformas'
      JOIN "features" pdf ON pdf."code" = 'proformaPdf'
      WHERE cf."is_enabled"
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "company_features" WHERE "feature_id" IN
        (SELECT "feature_id" FROM "features" WHERE "code" = 'proformaPdf')
    `);
    await queryRunner.query(
      `DELETE FROM "features" WHERE "code" = 'proformaPdf'`,
    );
  }
}
