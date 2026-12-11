import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { ApiErrorDetail, ApiErrorEnvelope } from '../http/api-response';

const STATUS_TO_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_SERVER_ERROR',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const path = request?.originalUrl || request?.url || '';
    const timestamp = new Date().toISOString();

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const prismaError = this.mapPrismaError(exception);
      const body: ApiErrorEnvelope = {
        success: false,
        error: prismaError,
        path,
        timestamp,
      };
      response.status(prismaError.statusCode).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const raw = exception.getResponse();
      const mapped = this.mapHttpException(statusCode, raw);
      const body: ApiErrorEnvelope = {
        success: false,
        error: mapped,
        path,
        timestamp,
      };
      response.status(statusCode).json(body);
      return;
    }

    this.logger.error(
      `Unhandled exception on ${request?.method || 'HTTP'} ${path}`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    const body: ApiErrorEnvelope = {
      success: false,
      error: {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Terjadi kesalahan internal pada server.',
      },
      path,
      timestamp,
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }

  private mapPrismaError(exception: Prisma.PrismaClientKnownRequestError) {
    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta?.target as string[] | undefined)?.join(', ') || 'field';
        return {
          statusCode: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Data sudah terdaftar (${target}).`,
        };
      }
      case 'P2003': {
        return {
          statusCode: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Operasi ditolak karena data masih terhubung dengan data lain.',
        };
      }
      case 'P2025': {
        return {
          statusCode: HttpStatus.NOT_FOUND,
          code: 'NOT_FOUND',
          message: 'Data tidak ditemukan.',
        };
      }
      default: {
        return {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          code: 'DATABASE_ERROR',
          message: 'Terjadi kesalahan pada basis data.',
        };
      }
    }
  }

  private mapHttpException(statusCode: number, raw: string | object) {
    const defaultCode = STATUS_TO_CODE[statusCode] || 'HTTP_ERROR';

    if (typeof raw === 'string') {
      return {
        statusCode,
        code: defaultCode,
        message: raw,
      };
    }

    const obj = raw as {
      code?: string;
      message?: string | string[];
      details?: ApiErrorDetail[];
    };

    const code = typeof obj.code === 'string' && obj.code ? obj.code : defaultCode;
    let message = 'Permintaan gagal diproses.';
    if (Array.isArray(obj.message) && obj.message.length > 0) {
      message = obj.message.join(', ');
    } else if (typeof obj.message === 'string' && obj.message.trim()) {
      message = obj.message;
    }

    return {
      statusCode,
      code,
      message,
      ...(Array.isArray(obj.details) && obj.details.length > 0 ? { details: obj.details } : {}),
    };
  }
}
