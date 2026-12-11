import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Response } from 'express';
import { Observable, map } from 'rxjs';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator';
import { ApiPayload, ApiSuccessEnvelope } from '../http/api-response';

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const decoratorMessage = this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      map((result: unknown) => {
        const res = context.switchToHttp().getResponse<Response>();
        if (res.headersSent) {
          return result;
        }

        const timestamp = new Date().toISOString();

        if (result instanceof ApiPayload) {
          const envelope: ApiSuccessEnvelope<unknown, unknown> = {
            success: true,
            message: result.options.message ?? decoratorMessage ?? 'OK',
            data: result.data,
            ...(result.options.meta !== undefined ? { meta: result.options.meta } : {}),
            timestamp,
          };
          return envelope;
        }

        const envelope: ApiSuccessEnvelope<unknown> = {
          success: true,
          message: decoratorMessage ?? 'OK',
          data: result === undefined ? null : result,
          timestamp,
        };
        return envelope;
      }),
    );
  }
}
