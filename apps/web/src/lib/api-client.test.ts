import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, apiRequestEnvelope, apiRequestPaginated } from './api-client';

function mockJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('api-client envelope handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps data from standard success envelope via apiRequest', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        success: true,
        message: 'OK',
        data: { status: 'ok', database: 'up' },
        timestamp: '2026-12-08T01:30:00.000Z',
      }),
    );

    const data = await apiRequest<{ status: string; database: string }>('/health');
    expect(data).toEqual({ status: 'ok', database: 'up' });
  });

  it('preserves message and null data via apiRequestEnvelope', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        success: true,
        message: 'Departemen berhasil dihapus.',
        data: null,
        timestamp: '2026-12-08T01:30:00.000Z',
      }),
    );

    const envelope = await apiRequestEnvelope<null>('/departments/dept-1', { method: 'DELETE' });
    expect(envelope.success).toBe(true);
    expect(envelope.message).toBe('Departemen berhasil dihapus.');
    expect(envelope.data).toBeNull();
  });

  it('maps paginated envelope data & meta into PaginatedResponse via apiRequestPaginated', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse({
        success: true,
        message: 'OK',
        data: [{ id: 'emp-1' }],
        meta: { page: 2, limit: 10, total: 15, totalPages: 2 },
        timestamp: '2026-12-08T01:30:00.000Z',
      }),
    );

    const paginated = await apiRequestPaginated<{ id: string }>('/employees?page=2&limit=10');
    expect(paginated).toEqual({
      items: [{ id: 'emp-1' }],
      meta: { page: 2, limit: 10, total: 15, totalPages: 2 },
    });
  });

  it('parses standardized error envelope with code and field details into ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockJsonResponse(
        {
          success: false,
          error: {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            message: 'Format email tidak valid.',
            details: [{ field: 'email', messages: ['Format email tidak valid.'] }],
          },
          path: '/api/auth/login',
          timestamp: '2026-12-08T01:30:00.000Z',
        },
        400,
      ),
    );

    await expect(
      apiRequest('/auth/login', { method: 'POST', body: { email: 'bad', password: '123' } }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Format email tidak valid.',
      details: [{ field: 'email', messages: ['Format email tidak valid.'] }],
      path: '/api/auth/login',
    } satisfies Partial<ApiError>);
  });
});
