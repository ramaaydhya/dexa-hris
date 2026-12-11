import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

function createHostMock(url = '/api/test') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: url, method: 'POST' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('formats validation errors with VALIDATION_ERROR code and field details', () => {
    const { host, status, json } = createHostMock('/api/auth/login');
    const exception = new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Format email tidak valid.',
      details: [{ field: 'email', messages: ['Format email tidak valid.'] }],
    });

    filter.catch(exception, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        path: '/api/auth/login',
        error: {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Format email tidak valid.',
          details: [{ field: 'email', messages: ['Format email tidak valid.'] }],
        },
      }),
    );
  });

  it('formats standard HttpException into error envelope without details', () => {
    const { host, status, json } = createHostMock('/api/attendances/clock-in');
    filter.catch(new ConflictException('Anda sudah melakukan clock-in hari ini.'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        path: '/api/attendances/clock-in',
        error: {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Anda sudah melakukan clock-in hari ini.',
        },
      }),
    );
  });

  it('maps Prisma P2002 unique constraint error to 409 CONFLICT envelope', () => {
    const { host, status, json } = createHostMock('/api/departments');
    const prismaError = new Prisma.PrismaClientKnownRequestError('Unique failed', {
      code: 'P2002',
      clientVersion: '6.8.2',
      meta: { target: ['code'] },
    });

    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Data sudah terdaftar (code).',
        },
      }),
    );
  });
});
