import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  getRequiredConfig,
  getRequiredNumberConfig,
} from './common/config/env.validation';
import { configureHttpApp } from './common/http/configure-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );

  const corsOrigin = getRequiredConfig(configService, 'CORS_ORIGIN');
  app.enableCors({
    origin: corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  });

  configureHttpApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('DexaHRIS API')
    .setDescription(
      'REST API untuk Aplikasi Absensi WFH Karyawan & Monitoring Karyawan (DexaHRIS). ' +
        'Seluruh respons JSON menggunakan standar envelope { success, message, data, meta?, timestamp } atau { success: false, error, path, timestamp }.',
    )
    .setVersion('1.0')
    .addCookieAuth('access_token')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = getRequiredNumberConfig(configService, 'PORT');
  await app.listen(port);
  console.log(`DexaHRIS API running on http://localhost:${port}/api (Swagger: /api/docs)`);
}

bootstrap();
