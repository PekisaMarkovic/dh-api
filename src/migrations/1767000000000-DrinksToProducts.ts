import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drinks become products (the same rows and ids, only renamed), also in the JSON that was saved
 * with the old names. Every product gets a type (a paid feature of its own), and variants
 * (0.33L, PB, 19G...) that are put into its name.
 */
export class DrinksToProducts1767000000000 implements MigrationInterface {
  name = 'DrinksToProducts1767000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.rename(queryRunner, 'drinks', 'products', 'drink', 'product');
    await this.renameJson(queryRunner, 'drink', 'product');

    // the base of everything that works with articles, `drinks` stays as the feature of its type
    await queryRunner.query(
      `INSERT INTO "features" ("code", "is_active") VALUES ('products', true) ON CONFLICT ("code") DO NOTHING`,
    );
    await queryRunner.query(`
      INSERT INTO "company_features" ("company_id", "feature_id", "is_enabled")
      SELECT cf."company_id", p."feature_id", cf."is_enabled"
      FROM "company_features" cf
      JOIN "features" d ON d."feature_id" = cf."feature_id" AND d."code" = 'drinks'
      JOIN "features" p ON p."code" = 'products'
      ON CONFLICT DO NOTHING
    `);

    // the code of a type is the code of its feature
    await queryRunner.query(`
      CREATE TABLE "product_types" (
        "product_type_id" SERIAL PRIMARY KEY,
        "code" varchar(50) NOT NULL UNIQUE,
        "name" varchar(100) NOT NULL
      )
    `);
    await queryRunner.query(
      `INSERT INTO "product_types" ("code", "name") VALUES ('drinks', 'Pića')`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "product_type_id" integer NOT NULL DEFAULT 1 REFERENCES "product_types"("product_type_id")`,
    );
    // the name without the variants, null = the name was never taken apart
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "base_name" varchar(150)`,
    );

    await queryRunner.query(`
      CREATE TABLE "variant_types" (
        "variant_type_id" SERIAL PRIMARY KEY,
        "code" varchar(50) NOT NULL UNIQUE,
        "name" varchar(100) NOT NULL,
        "position" integer NOT NULL DEFAULT 0
      )
    `);
    await queryRunner.query(
      `INSERT INTO "variant_types" ("code", "name", "position") VALUES ('variant', 'Varijante', 1), ('package', 'Ambalaža', 2)`,
    );
    await queryRunner.query(`
      CREATE TABLE "variants" (
        "variant_id" SERIAL PRIMARY KEY,
        "company_id" integer NOT NULL REFERENCES "companies"("company_id") ON DELETE CASCADE,
        "variant_type_id" integer NOT NULL REFERENCES "variant_types"("variant_type_id"),
        "value" varchar(50) NOT NULL,
        "is_returnable" boolean NOT NULL DEFAULT false,
        CONSTRAINT "UQ_variants_value" UNIQUE ("company_id", "variant_type_id", "value")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "product_variants" (
        "product_id" integer NOT NULL CONSTRAINT "FK_product_variants_product" REFERENCES "products"("product_id") ON DELETE CASCADE,
        "variant_id" integer NOT NULL CONSTRAINT "FK_product_variants_variant" REFERENCES "variants"("variant_id") ON DELETE CASCADE,
        CONSTRAINT "PK_product_variants" PRIMARY KEY ("product_id", "variant_id")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "product_variants"`);
    await queryRunner.query(`DROP TABLE "variants"`);
    await queryRunner.query(`DROP TABLE "variant_types"`);
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "base_name", DROP COLUMN "product_type_id"`,
    );
    await queryRunner.query(`DROP TABLE "product_types"`);
    await queryRunner.query(
      `DELETE FROM "company_features" WHERE "feature_id" IN (SELECT "feature_id" FROM "features" WHERE "code" = 'products')`,
    );
    await queryRunner.query(
      `DELETE FROM "feature_requests" WHERE "feature_id" IN (SELECT "feature_id" FROM "features" WHERE "code" = 'products')`,
    );
    await queryRunner.query(`DELETE FROM "features" WHERE "code" = 'products'`);
    await this.renameJson(queryRunner, 'product', 'drink');
    await this.rename(queryRunner, 'products', 'drinks', 'product', 'drink');
  }

  /** The tables, columns, sequences, constraints and indexes that have the word in their name */
  private async rename(
    queryRunner: QueryRunner,
    table: string,
    newTable: string,
    word: string,
    newWord: string,
  ) {
    await queryRunner.query(`ALTER TABLE "${table}" RENAME TO "${newTable}"`);
    await queryRunner.query(
      `ALTER TABLE "${word}_categories" RENAME TO "${newWord}_categories"`,
    );
    await queryRunner.query(`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN SELECT table_name, column_name FROM information_schema.columns
          WHERE table_schema = current_schema() AND column_name LIKE '%${word}_id'
        LOOP
          EXECUTE format('ALTER TABLE %I RENAME COLUMN %I TO %I',
            r.table_name, r.column_name, replace(r.column_name, '${word}', '${newWord}'));
        END LOOP;
        FOR r IN SELECT conrelid::regclass AS tab, conname FROM pg_constraint
          WHERE connamespace = current_schema()::regnamespace AND conname LIKE '%${word}%'
        LOOP
          EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I',
            r.tab, r.conname, replace(r.conname, '${word}', '${newWord}'));
        END LOOP;
        FOR r IN SELECT relname, relkind FROM pg_class
          WHERE relnamespace = current_schema()::regnamespace AND relkind IN ('i', 'S') AND relname LIKE '%${word}%'
        LOOP
          EXECUTE format('ALTER %s %I RENAME TO %I',
            CASE r.relkind WHEN 'S' THEN 'SEQUENCE' ELSE 'INDEX' END,
            r.relname, replace(r.relname, '${word}', '${newWord}'));
        END LOOP;
      END $$
    `);
  }

  /** The names inside the saved JSON: the picked articles of the sites, the AI answers, the notifications */
  private async renameJson(
    queryRunner: QueryRunner,
    word: string,
    newWord: string,
  ) {
    await queryRunner.query(`
      UPDATE "sections"
      SET "content" = (("content"::jsonb - '${word}Ids') || jsonb_build_object('${newWord}Ids', "content"::jsonb -> '${word}Ids'))
      WHERE "content"::jsonb ? '${word}Ids'
    `);
    await queryRunner.query(`
      UPDATE "notifications"
      SET "data" = (("data"::jsonb - '${word}s') || jsonb_build_object('${newWord}s', "data"::jsonb -> '${word}s'))
      WHERE "data"::jsonb ? '${word}s'
    `);
    await queryRunner.query(`
      UPDATE "purchase_imports"
      SET "ai_response" = replace("ai_response"::text, '"${word}Id":', '"${newWord}Id":')::jsonb
      WHERE "ai_response"::text LIKE '%"${word}Id":%'
    `);
  }
}
