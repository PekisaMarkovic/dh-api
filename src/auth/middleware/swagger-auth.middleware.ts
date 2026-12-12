import { NextFunction, Request, Response } from 'express';
import { ClientRoleEnums } from '@/auth/enums';
import { AuthService } from '@/auth/services/auth.service';
import { userHasAnyRole } from '@/common/helpers/auth.helpers';
import { User } from '@/users/entities/user.entity';

/** Only the pages of the documentation, the rest of the api has its own guards */
const DOC_PATHS = new Set(['/', '/api', '/api/', '/api-json', '/swagger.json']);

/** Locally (ENVIROMENT=local or not set) the documentation is open to everyone */
export const isLocalEnvironment = (environment?: string) => {
  const value = environment?.trim().toLowerCase();

  return !value || value === 'local';
};

/**
 * The documentation asks for the email and the password of a super admin of the app
 * (HTTP Basic, the browser shows its own login window).
 * shortcut: no rate limit on the attempts, same as the normal login; add one if the docs stay public on the internet
 */
export const swaggerAuth =
  (authService: Pick<AuthService, 'validateUser'>) =>
  async (req: Request, res: Response, next: NextFunction) => {
    if (!DOC_PATHS.has(req.path)) {
      return next();
    }

    const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
    const decoded =
      scheme === 'Basic' && encoded
        ? Buffer.from(encoded, 'base64').toString()
        : '';
    const separator = decoded.indexOf(':');

    if (separator > 0) {
      const user = (await authService.validateUser({
        email: decoded.slice(0, separator),
        password: decoded.slice(separator + 1),
      })) as unknown as User | null;

      if (user && userHasAnyRole(user, [ClientRoleEnums.SUPER_ADMIN])) {
        return next();
      }
    }

    res.setHeader('WWW-Authenticate', 'Basic realm="DH API docs"');
    res.status(401).send('Unauthorized');
  };
