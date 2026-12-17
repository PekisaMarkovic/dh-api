import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getDashboardUrl } from '@/common/helpers/url.helpers';
import { UsersService } from '@/users/services/users.service';

/**
 * The people of the main company (the owner of the product) work only in the super admin app.
 * The app is told apart by the Origin that the browser sends, so this is a rule of the product,
 * not a protection from someone who writes their own requests.
 */
export const assertDashboardAllowed = async (
  origin: unknown,
  email: string,
  configService: ConfigService,
  usersService: UsersService,
) => {
  if (origin !== getDashboardUrl(configService)) return;

  if (await usersService.isInMainCompany(email)) {
    throw new ForbiddenException(
      'This account can sign in only to the admin application.',
    );
  }
};
