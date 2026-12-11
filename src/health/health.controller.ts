import { Controller, Get } from '@nestjs/common';
import { Public } from '@/auth/decorators/public.decorator';

/** Liveness only, it does not check the database */
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}
