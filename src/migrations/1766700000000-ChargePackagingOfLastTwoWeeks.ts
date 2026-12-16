import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Data only: the proformas of the last two weeks owe the packaging of every drink that has it now.
 * The drinks have to be added to the packaging before this runs, a migration runs only once.
 */
export class ChargePackagingOfLastTwoWeeks1766700000000
  implements MigrationInterface
{
  name = 'ChargePackagingOfLastTwoWeeks1766700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "proforma_items" i SET "has_packaging" = true
      FROM "proformas" p, "drinks" d
      WHERE p."proforma_id" = i."proforma_id" AND d."drink_id" = i."drink_id"
        AND d."has_packaging" AND NOT i."has_packaging"
        AND p."status" <> 'returned' AND p."deleted_at" IS NULL
        AND p."created_at" >= now() - interval '14 days'
    `);
  }

  // the lines that were charged here can not be told apart from the others any more
  public async down(): Promise<void> {}
}
