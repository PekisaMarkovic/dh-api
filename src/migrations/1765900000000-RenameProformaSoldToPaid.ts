import { MigrationInterface, QueryRunner } from 'typeorm';

/** "sold" proformas are called "paid": the status and the two columns are renamed */
export class RenameProformaSoldToPaid1765900000000
  implements MigrationInterface
{
  name = 'RenameProformaSoldToPaid1765900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "proformas" RENAME COLUMN "sold_at" TO "paid_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "proformas" RENAME COLUMN "sold_by_id" TO "paid_by_id"`,
    );
    await queryRunner.query(
      `UPDATE "proformas" SET "status" = 'paid' WHERE "status" = 'sold'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "proformas" SET "status" = 'sold' WHERE "status" = 'paid'`,
    );
    await queryRunner.query(
      `ALTER TABLE "proformas" RENAME COLUMN "paid_by_id" TO "sold_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "proformas" RENAME COLUMN "paid_at" TO "sold_at"`,
    );
  }
}
