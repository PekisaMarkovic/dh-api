import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FEATURES_METADATA_KEY } from '@/features/decorators/require-feature.decorator';
import { FeatureEnum } from '@/features/feature.enum';
import { FeaturesService } from '@/features/services/features.service';

/** Checks @RequireFeature against the company of the logged in user. Public site routes are checked by ClientAccessGuard */
@Injectable()
export class FeaturesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly featuresService: FeaturesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<
      FeatureEnum[] | undefined
    >(FEATURES_METADATA_KEY, [context.getHandler(), context.getClass()]);
    const { user } = context.switchToHttp().getRequest();

    // no user = a public route, JwtAuthGuard already refused everything else
    if (!required?.length || !user) return true;

    if (await this.featuresService.has(user.companyId, ...required)) {
      return true;
    }

    throw new ForbiddenException(
      'This feature is not enabled for your company.',
    );
  }
}
