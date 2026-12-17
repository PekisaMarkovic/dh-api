import 'module-alias/register';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from '@/app.module';
import * as bodyParser from 'body-parser';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  getAdminUrls,
  getClientUrls,
  getDashboardUrl,
} from '@/common/helpers/url.helpers';
import { AllExceptionsFilter } from '@/common/filters';
import { AuthService } from '@/auth/services/auth.service';
import {
  isLocalEnvironment,
  swaggerAuth,
} from '@/auth/middleware/swagger-auth.middleware';

// http://localhost:4200 and http://localhost:4200/api (the documentation)
async function bootstrap() {
  const baseUrl = 'api';
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 4200);
  // production needs APP_DASHBOARD to be set, otherwise the app does not start
  const dashboard = getDashboardUrl(configService);
  // the dashboard, the client sites (APP_CLIENT) and the super admin app (APP_ADMIN)
  const origins = [
    dashboard,
    ...getClientUrls(configService),
    ...getAdminUrls(configService),
  ];

  const config = new DocumentBuilder()
    .setTitle('DH API')
    .setDescription('DH API')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      'access-token',
    )
    .build();

  app.setGlobalPrefix(baseUrl);

  // open locally, everywhere else only for a super admin of the app (HTTP Basic)
  if (!isLocalEnvironment(configService.get<string>('ENVIROMENT'))) {
    app.use(swaggerAuth(app.get(AuthService)));
  }

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(baseUrl, app, document);
  SwaggerModule.setup('', app, document, { jsonDocumentUrl: 'swagger.json' });

  app.enableCors({
    origin: origins,
    methods: 'GET,POST,PUT,DELETE,PATCH,OPTIONS',
    allowedHeaders:
      'Content-Type, Authorization, X-Portal-Type, X-Access-Key, X-Company-Id',
    credentials: true,
  });

  app.use(bodyParser.json({ limit: '50mb' }));
  app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen(port);
}
bootstrap();
