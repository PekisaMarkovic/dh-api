import { ClientRoleEnums } from '@/auth/enums';
import {
  isLocalEnvironment,
  swaggerAuth,
} from '@/auth/middleware/swagger-auth.middleware';

describe('swaggerAuth', () => {
  const basic = (credentials: string) =>
    `Basic ${Buffer.from(credentials).toString('base64')}`;
  const superAdmin = { roles: [{ name: ClientRoleEnums.SUPER_ADMIN }] };
  let validateUser: jest.Mock;
  let next: jest.Mock;
  let res: { setHeader: jest.Mock; status: jest.Mock; send: jest.Mock };

  const run = (path: string, authorization?: string) =>
    swaggerAuth({ validateUser })(
      { path, headers: { authorization } } as never,
      res as never,
      next,
    );

  beforeEach(() => {
    validateUser = jest.fn();
    next = jest.fn();
    res = { setHeader: jest.fn(), status: jest.fn(), send: jest.fn() };
    res.status.mockReturnValue(res);
  });

  it('should leave the other routes of the api alone', async () => {
    await run('/api/products');

    expect(next).toHaveBeenCalled();
    expect(validateUser).not.toHaveBeenCalled();
  });

  it.each(['/', '/api', '/api-json', '/swagger.json'])(
    'should ask for a login on %s',
    async (path) => {
      await run(path);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.setHeader).toHaveBeenCalledWith(
        'WWW-Authenticate',
        expect.stringContaining('Basic'),
      );
      expect(next).not.toHaveBeenCalled();
    },
  );

  it('should let a super admin in, also with a colon in the password', async () => {
    validateUser.mockResolvedValue(superAdmin);

    await run('/api', basic('boss@dh.rs:pa:ss'));

    expect(validateUser).toHaveBeenCalledWith({
      email: 'boss@dh.rs',
      password: 'pa:ss',
    });
    expect(next).toHaveBeenCalled();
  });

  it('should refuse a user that is not a super admin', async () => {
    validateUser.mockResolvedValue({
      roles: [{ name: ClientRoleEnums.ADMIN }],
    });

    await run('/', basic('admin@dh.rs:secret'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('should refuse a wrong password', async () => {
    validateUser.mockResolvedValue(null);

    await run('/', basic('boss@dh.rs:wrong'));

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should refuse a header that is not Basic', async () => {
    await run('/', 'Bearer abc');

    expect(validateUser).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });
});

describe('isLocalEnvironment', () => {
  it.each([undefined, '', 'local', ' LOCAL '])('should be local for %p', (v) =>
    expect(isLocalEnvironment(v)).toBe(true),
  );

  it.each(['production', 'staging'])('should not be local for %s', (v) =>
    expect(isLocalEnvironment(v)).toBe(false),
  );
});
