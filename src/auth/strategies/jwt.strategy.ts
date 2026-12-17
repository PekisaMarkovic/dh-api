import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '@/users/services/users.service';
import { ClientRoleEnums } from '@/auth/enums';
import { assertDashboardAllowed } from '@/auth/helpers/assert-dashboard-allowed';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: { headers: Record<string, unknown> }, payload: any) {
    // only runs if the token is valid and successfully verified.
    // If the token is valid, the validate method is called with the decoded payload.

    // Optionally, you can perform additional checks here, such as checking if
    // the user exists, is banned, whatever.
    const user = await this.usersService.getUserByEmail(payload.email);

    if (!user) {
      throw new UnauthorizedException();
    }

    await assertDashboardAllowed(
      req.headers.origin,
      user.email,
      this.configService,
      this.usersService,
    );

    // a super admin (dh-admin) looks at another company: every route then works with that one
    const companyId = Number(req.headers['x-company-id']);
    const isSuperAdmin = (user.roles ?? []).some(
      (role) => role.name === ClientRoleEnums.SUPER_ADMIN,
    );

    if (isSuperAdmin && Number.isInteger(companyId) && companyId > 0) {
      user.companyId = companyId;
    }

    return user;
  }
}
