import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AuthService } from '@/auth/services/auth.service';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '@/users/services/users.service';
import { assertDashboardAllowed } from '@/auth/helpers/assert-dashboard-allowed';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(
    private authService: AuthService,
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    // In this example, the passport-local strategy by default expects
    // properties called username and password in the request body.
    // Pass an options object to specify different property names,
    // for example: super({ usernameField: 'email' })
    super({ usernameField: 'email', passReqToCallback: true });
  }

  // For the local-strategy, Passport expects a validate() method with
  // the following signature: validate(username: string, password:string): any
  // The validate method in LocalStrategy is where the actual validation of user credentials happens, whereas
  // in our JWT Strategy, we called the validate method after the token's validity has been confirmed.
  async validate(
    req: { headers: Record<string, unknown> },
    email: string,
    password: string,
  ): Promise<any> {
    const user = await this.authService.validateUser({ email, password });

    if (!user) {
      throw new UnauthorizedException(
        'Invalid email or password. Please try again.',
      );
    }

    // only after the password, so it does not tell anything about an email
    await assertDashboardAllowed(
      req.headers.origin,
      email,
      this.configService,
      this.usersService,
    );

    return user;
  }
}
