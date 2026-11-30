import { MigrationInterface, QueryRunner } from 'typeorm';

/** A proforma can be marked as sold: when and by whom */
export class AddProformaSold1765800000000 implements MigrationInterface {
  name = 'AddProformaSold1765800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "proformas" ADD COLUMN IF NOT EXISTS "sold_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "proformas" ADD COLUMN IF NOT EXISTS "sold_by_id" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "proformas" DROP COLUMN IF EXISTS "sold_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "proformas" DROP COLUMN IF EXISTS "sold_at"`,
    );
  }
}
