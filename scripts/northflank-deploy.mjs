import { setTimeout as sleep } from 'node:timers/promises';

const TOKEN = process.env.NORTHFLANK_API_TOKEN;
const SHA = process.env.GITHUB_SHA;
const HEALTH_URL = process.env.HEALTH_CHECK_URL;

const PROJECT = 'default';
const SERVICE = 'dh-api';
const JOB = 'dh-api-migrations';
const BRANCH = 'production';

const BASE_URL = `https://api.northflank.com/v1/projects/${PROJECT}`;

if (!TOKEN || !SHA) {
  throw new Error('Missing required environment variables');
}

async function request(path, method = 'GET', body) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    // the body says which field Northflank rejected
    throw new Error(
      `Northflank API: ${method} ${path}: ${response.status} ${await response.text()}`,
    );
  }

  const result = await response.json();

  return result.data;
}

async function waitFor(label, check, timeout = 900000) {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    if (await check()) {
      console.log(`${label}: SUCCESS`);
      return;
    }

    await sleep(10000);
  }

  throw new Error(`${label}: TIMEOUT`);
}

async function main() {
  // 1. Start build for the exact Git commit
  console.log('Starting Northflank build...');

  const build = await request(`/services/${SERVICE}/build`, 'POST', {
    sha: SHA,
  });

  const buildId = build.id;

  if (!buildId) {
    throw new Error('Missing build ID');
  }

  console.log(`Build ID: ${buildId}`);

  // 2. Wait for build completion
  await waitFor('Build', async () => {
    const result = await request(`/services/${SERVICE}/build/${buildId}`);

    console.log(`Build status: ${result.status}`);

    if (result.concluded && !result.success) {
      throw new Error('Build failed');
    }

    if (result.status === 'SUCCESS') {
      if (result.sha !== SHA) {
        throw new Error('Build commit mismatch');
      }

      return true;
    }

    return false;
  });

  const internal = {
    id: SERVICE,
    branch: BRANCH,
    buildId,
  };

  // 3. Run production migrations
  console.log('Starting database migrations...');

  const run = await request(`/jobs/${JOB}/runs`, 'POST', {
    deployment: {
      internal,
      buildpack: {
        configType: 'customCommand',
        customCommand: 'pnpm run migration:run:prod',
      },
    },
  });

  if (!run.id) {
    throw new Error('Missing migration run ID');
  }

  // 4. Wait for migration completion
  await waitFor('Migrations', async () => {
    const result = await request(`/jobs/${JOB}/runs/${run.id}`);

    console.log(`Migration status: ${result.status}`);

    if (
      result.status === 'FAILED' ||
      (result.concluded && result.status !== 'SUCCESS')
    ) {
      throw new Error('Database migration failed');
    }

    return result.concluded && result.status === 'SUCCESS';
  });

  // 5. Deploy the exact same build
  console.log('Deploying application...');

  await request(`/services/${SERVICE}/deployment`, 'POST', { internal });

  // 6. Confirm deployment build selection
  await waitFor('Deployment selection', async () => {
    const result = await request(`/services/${SERVICE}/deployment`);

    return result.internal?.buildId === buildId;
  });

  // 7. HTTP smoke test, the old instance can still be the one answering
  if (!HEALTH_URL) {
    console.log('Deployment submitted, HEALTH_CHECK_URL not set: not checked');
    return;
  }

  await waitFor(
    'Health check',
    async () => {
      try {
        const response = await fetch(HEALTH_URL, {
          signal: AbortSignal.timeout(10000),
        });

        return response.ok;
      } catch {
        return false;
      }
    },
    300000,
  );

  console.log('Deployment submitted and health check passed');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
