import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '@/users/services/users.service';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from '@/auth/services/auth.service';
import { LocalStrategy } from '@/auth/strategies/local.strategy';

describe('LocalStrategy', () => {
  let strategy: LocalStrategy;
  let authService: { validateUser: jest.Mock };
  let usersService: { isInMainCompany: jest.Mock };
  const request = { headers: {} };
  const dashboard = { headers: { origin: 'http://localhost:4300' } };

  beforeEach(async () => {
    authService = { validateUser: jest.fn() };
    usersService = { isInMainCompany: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LocalStrategy,
        { provide: AuthService, useValue: authService },
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: UsersService, useValue: usersService },
      ],
    }).compile();

    strategy = module.get(LocalStrategy);
  });

  it('should return the user when the email and the password are right', async () => {
    const user = { userId: 7 };
    authService.validateUser.mockResolvedValue(user);

    await expect(
      strategy.validate(request, 'ana@drinkhouse.rs', 'tajna123'),
    ).resolves.toBe(user);
    expect(authService.validateUser).toHaveBeenCalledWith({
      email: 'ana@drinkhouse.rs',
      password: 'tajna123',
    });
  });

  it('should throw UnauthorizedException when they are not, without saying which one is wrong', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(
      strategy.validate(request, 'ana@drinkhouse.rs', 'pogresna'),
    ).rejects.toThrow(
      new UnauthorizedException('Invalid email or password. Please try again.'),
    );
  });

  it('should keep the main company out of the dashboard, but not out of the admin app', async () => {
    authService.validateUser.mockResolvedValue({ userId: 1 });

    await expect(
      strategy.validate(dashboard, 'ana@stockly.rs', 'tajna123'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      strategy.validate(request, 'ana@stockly.rs', 'tajna123'),
    ).resolves.toEqual({ userId: 1 });
  });
});
