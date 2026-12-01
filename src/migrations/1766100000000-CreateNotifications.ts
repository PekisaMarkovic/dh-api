import { MigrationInterface, QueryRunner } from 'typeorm';

/** Notifications of the users (new and cancelled orders, low stock, unpaid proformas) */
export class CreateNotifications1766100000000 implements MigrationInterface {
  name = 'CreateNotifications1766100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notifications" (
        "notification_id" SERIAL PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("user_id") ON DELETE CASCADE,
        "company_id" integer NOT NULL,
        "type" varchar(30) NOT NULL,
        "entity_id" integer,
        "data" jsonb NOT NULL DEFAULT '{}',
        "read_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notifications_user_created" ON "notifications" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notifications_type_entity" ON "notifications" ("type", "entity_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications"`);
  }
}
