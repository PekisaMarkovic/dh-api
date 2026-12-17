import { ConfigService } from '@nestjs/config';

const LOCAL_DASHBOARD_URL = 'http://localhost:4300';
const LOCAL_CLIENT_URL = 'http://localhost:4350';
const LOCAL_ADMIN_URL = 'http://localhost:4400';

/**
 * The address of the dashboard, used in the links of the emails and for CORS.
 *
 * - production: APP_DASHBOARD is the one domain of the app and it has to be set,
 *   a link that points to localhost would be useless to the person that gets it
 * - everything else: APP_DASHBOARD if it is set, otherwise localhost:4300
 */
export const getDashboardUrl = (configService: ConfigService): string => {
  const configured = configService.get<string>('APP_DASHBOARD')?.trim();
  const isProduction = configService.get('ENVIROMENT') === 'production';

  if (isProduction) {
    if (!configured || /localhost|127\.0\.0\.1/.test(configured)) {
      throw new Error(
        'APP_DASHBOARD must be the production domain of the dashboard, e.g. https://app.example.com',
      );
    }
  }

  return (configured || LOCAL_DASHBOARD_URL).replace(/\/+$/, '');
};

// a comma separated list of addresses, in production only what is listed and never localhost
const getUrlList = (
  configService: ConfigService,
  key: string,
  local: string,
): string[] => {
  const isProduction = configService.get('ENVIROMENT') === 'production';
  const configured = (configService.get<string>(key) ?? '')
    .split(',')
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (isProduction) {
    return configured.filter((url) => !/localhost|127\.0\.0\.1/.test(url));
  }

  return configured.length ? configured : [local];
};

/**
 * The addresses of the white label client sites (Next.js) that CORS allows next to the dashboard.
 * APP_CLIENT can hold several, locally localhost:4350 when it is empty.
 */
export const getClientUrls = (configService: ConfigService): string[] =>
  getUrlList(configService, 'APP_CLIENT', LOCAL_CLIENT_URL);

/** The super admin app (APP_ADMIN) for CORS, locally localhost:4400 when it is empty */
export const getAdminUrls = (configService: ConfigService): string[] =>
  getUrlList(configService, 'APP_ADMIN', LOCAL_ADMIN_URL);
