import { MigrationInterface, QueryRunner } from 'typeorm';

/** An optional profile picture of a user */
export class AddUserImage1766000000000 implements MigrationInterface {
  name = 'AddUserImage1766000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "image_id" integer`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_users_image') THEN
          ALTER TABLE "users" ADD CONSTRAINT "FK_users_image"
            FOREIGN KEY ("image_id") REFERENCES "images"("image_id") ON DELETE SET NULL;
        END IF;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "image_id"`,
    );
  }
}
