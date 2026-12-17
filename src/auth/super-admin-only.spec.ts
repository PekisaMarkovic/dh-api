import { ClientRoleEnums } from '@/auth/enums';
import { ROLES_METEDATA_KEY } from '@/auth/decorators';
import { rolesOf } from '@/common/testing/controller.helpers';
import { CompaniesController } from '@/companies/controllers/companies.controller';
import { AdminFeaturesController } from '@/features/controllers/admin-features.controller';
import { AdminUsersController } from '@/users/controllers/admin-users.controller';

describe('only a super admin', () => {
  it.each([AdminFeaturesController, AdminUsersController])(
    'can use %p (features, requests, users of every company)',
    (controller) => {
      expect(Reflect.getMetadata(ROLES_METEDATA_KEY, controller)).toEqual([
        ClientRoleEnums.SUPER_ADMIN,
      ]);
      // a role on a method would replace the one of the class
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        if (name === 'constructor') continue;

        expect(rolesOf(controller.prototype[name])).toBeUndefined();
      }
    },
  );

  it.each(['create', 'remove'] as const)('can %s a company', (method) => {
    expect(rolesOf(CompaniesController.prototype[method])).toEqual([
      ClientRoleEnums.SUPER_ADMIN,
    ]);
  });
});
