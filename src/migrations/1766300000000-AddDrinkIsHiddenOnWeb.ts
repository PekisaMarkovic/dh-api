import { MigrationInterface, QueryRunner } from 'typeorm';

/** A drink can be hidden on the site, it stays in the dashboard */
export class AddDrinkIsHiddenOnWeb1766300000000 implements MigrationInterface {
  name = 'AddDrinkIsHiddenOnWeb1766300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "drinks" ADD COLUMN IF NOT EXISTS "is_hidden_on_web" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "drinks" DROP COLUMN IF EXISTS "is_hidden_on_web"`,
    );
  }
}
