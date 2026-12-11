import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { ApiPayload } from '../http/api-response';
import { ResponseEnvelopeInterceptor } from './response-envelope.interceptor';

function createHttpContext(headersSent = false): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getResponse: () => ({ headersSent }),
    }),
  } as unknown as ExecutionContext;
}

describe('ResponseEnvelopeInterceptor', () => {
  it('wraps plain response data into the standard success envelope', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new ResponseEnvelopeInterceptor(reflector);

    const result = (await lastValueFrom(
      interceptor.intercept(createHttpContext(), { handle: () => of({ id: '1' }) }),
    )) as Record<string, unknown>;

    expect(result.success).toBe(true);
    expect(result.message).toBe('OK');
    expect(result.data).toEqual({ id: '1' });
    expect(result.meta).toBeUndefined();
    expect(typeof result.timestamp).toBe('string');
  });

  it('applies @ResponseMessage metadata when present', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue('Login berhasil.'),
    } as unknown as Reflector;
    const interceptor = new ResponseEnvelopeInterceptor(reflector);

    const result = (await lastValueFrom(
      interceptor.intercept(createHttpContext(), { handle: () => of({ user: { id: 'u1' } }) }),
    )) as Record<string, unknown>;

    expect(result.success).toBe(true);
    expect(result.message).toBe('Login berhasil.');
    expect(result.data).toEqual({ user: { id: 'u1' } });
  });

  it('unwraps ApiPayload.paginated into top-level data array and meta object', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new ResponseEnvelopeInterceptor(reflector);

    const payload = ApiPayload.paginated([{ id: '1' }], {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const result = (await lastValueFrom(
      interceptor.intercept(createHttpContext(), { handle: () => of(payload) }),
    )) as Record<string, unknown>;

    expect(result.success).toBe(true);
    expect(result.message).toBe('OK');
    expect(result.data).toEqual([{ id: '1' }]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
  });

  it('unwraps ApiPayload.message with data=null', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new ResponseEnvelopeInterceptor(reflector);

    const result = (await lastValueFrom(
      interceptor.intercept(createHttpContext(), {
        handle: () => of(ApiPayload.message('Berhasil keluar dari sistem.')),
      }),
    )) as Record<string, unknown>;

    expect(result.success).toBe(true);
    expect(result.message).toBe('Berhasil keluar dari sistem.');
    expect(result.data).toBeNull();
  });

  it('passes through untouched when headers are already sent (binary stream)', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new ResponseEnvelopeInterceptor(reflector);

    const result = await lastValueFrom(
      interceptor.intercept(createHttpContext(true), { handle: () => of(undefined) }),
    );

    expect(result).toBeUndefined();
  });
});
