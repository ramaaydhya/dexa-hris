import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';
import { createAppValidationPipe } from '../pipes/validation.pipe';

export function configureHttpApp(app: INestApplication) {
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.useGlobalPipes(createAppValidationPipe());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new AllExceptionsFilter());
}
