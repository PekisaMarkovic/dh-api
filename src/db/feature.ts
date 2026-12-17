/**
 * Features of the companies, until there is an admin app:
 *   pnpm feature                              every company and what it has
 *   pnpm feature <companyId> <code> on|off    one company
 *   pnpm feature all <code> on|off            switch a feature off (or back on) for everyone
 *   pnpm feature grant-all                    every company gets every feature, what is switched off stays off
 * In production (compiled by `pnpm build`): pnpm feature:prod ...
 */
import { DataSource } from 'typeorm';
import config from './data-source';
import { FeatureEnum } from '../features/feature.enum';
import { resolveFeatures } from '../features/feature.helpers';

// only raw queries are run, the SQL of them is not printed
const dataSource = new DataSource({ ...config.options, logging: false });
const codes = Object.values(FeatureEnum) as string[];

async function main() {
  const [target, code, state] = process.argv.slice(2);

  const isGrantAll = target === 'grant-all';

  if (
    target &&
    !isGrantAll &&
    (!codes.includes(code) || !['on', 'off'].includes(state))
  ) {
    throw new Error(
      `Usage: pnpm feature [grant-all | <companyId>|all <${codes.join('|')}> on|off]`,
    );
  }

  await dataSource.initialize();

  if (isGrantAll) {
    await dataSource.query(
      `INSERT INTO company_features (company_id, feature_id)
       SELECT c.company_id, f.feature_id FROM companies c, features f
       WHERE c.deleted_at IS NULL
       ON CONFLICT (company_id, feature_id) DO NOTHING`,
    );
  } else if (target === 'all') {
    await dataSource.query(
      `UPDATE features SET is_active = $2, updated_at = now() WHERE code = $1`,
      [code, state === 'on'],
    );
  } else if (target) {
    // an unknown company fails on the foreign key
    await dataSource.query(
      `INSERT INTO company_features (company_id, feature_id, is_enabled)
       SELECT $1, feature_id, $3 FROM features WHERE code = $2
       ON CONFLICT (company_id, feature_id) DO UPDATE SET is_enabled = $3, updated_at = now()`,
      [Number(target), code, state === 'on'],
    );
  }

  const rows = await dataSource.query<
    {
      companyId: number;
      name: string;
      bought: FeatureEnum[];
      off: FeatureEnum[];
    }[]
  >(`
    SELECT c.company_id AS "companyId", c.name,
      array_remove(array_agg(CASE WHEN cf.is_enabled THEN f.code END), NULL) AS bought,
      array_remove(array_agg(CASE WHEN NOT cf.is_enabled THEN f.code END), NULL) ||
        ARRAY(SELECT code FROM features WHERE NOT is_active) AS off
    FROM companies c
    LEFT JOIN company_features cf ON cf.company_id = c.company_id
    LEFT JOIN features f ON f.feature_id = cf.feature_id
    WHERE c.deleted_at IS NULL
    GROUP BY c.company_id ORDER BY c.company_id
  `);

  for (const { companyId, name, bought, off } of rows) {
    console.log(
      `${companyId} ${name}\n  bought: ${bought.join(', ') || '-'}\n  uses:   ${resolveFeatures(bought, off).join(', ') || '-'}`,
    );
  }

  await dataSource.destroy();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
