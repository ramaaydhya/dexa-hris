import type {
  ApiErrorDetail,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  PaginatedResponse,
  PaginationMeta,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: ApiErrorDetail[];
  path?: string;
  timestamp?: string;

  constructor(
    message: string,
    status: number,
    options: {
      code?: string;
      details?: ApiErrorDetail[];
      path?: string;
      timestamp?: string;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options.code || 'HTTP_ERROR';
    this.details = options.details;
    this.path = options.path;
    this.timestamp = options.timestamp;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function isErrorEnvelope(payload: unknown): payload is ApiErrorEnvelope {
  return (
    Boolean(payload) &&
    typeof payload === 'object' &&
    'success' in (payload as Record<string, unknown>) &&
    (payload as { success?: unknown }).success === false &&
    'error' in (payload as Record<string, unknown>) &&
    typeof (payload as { error?: unknown }).error === 'object' &&
    (payload as { error?: unknown }).error !== null
  );
}

function parseErrorPayload(payload: unknown, status: number, fallback: string): ApiError {
  if (isErrorEnvelope(payload)) {
    return new ApiError(payload.error.message || fallback, payload.error.statusCode || status, {
      code: payload.error.code,
      details: payload.error.details,
      path: payload.path,
      timestamp: payload.timestamp,
    });
  }

  if (payload && typeof payload === 'object' && 'message' in payload) {
    const msg = (payload as { message?: string | string[] }).message;
    if (Array.isArray(msg) && msg.length > 0) {
      return new ApiError(msg.join(', '), status);
    }
    if (typeof msg === 'string' && msg.trim()) {
      return new ApiError(msg, status);
    }
  }

  return new ApiError(fallback, status);
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

export async function apiRequestEnvelope<T, M = undefined>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiSuccessEnvelope<T, M>> {
  const { body, headers, skipAuthRefresh = false, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const requestInit: RequestInit = {
    ...rest,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(headers || {}),
    },
    body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
  };

  let response = await fetch(`/api${path}`, requestInit);

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await attemptRefresh();
    if (refreshed) {
      response = await fetch(`/api${path}`, requestInit);
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw parseErrorPayload(
      payload,
      response.status,
      'Terjadi kesalahan saat menghubungi server.',
    );
  }

  return payload as ApiSuccessEnvelope<T, M>;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const envelope = await apiRequestEnvelope<T>(path, options);
  return envelope.data;
}

export async function apiRequestPaginated<T>(
  path: string,
  options: RequestOptions = {},
): Promise<PaginatedResponse<T>> {
  const envelope = await apiRequestEnvelope<T[], PaginationMeta>(path, options);
  return {
    items: envelope.data,
    meta: envelope.meta ?? {
      page: 1,
      limit: envelope.data.length,
      total: envelope.data.length,
      totalPages: 1,
    },
  };
}

export function buildQueryString(params: Record<string, string | number | boolean | undefined>) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== 'ALL') {
      sp.set(key, String(value));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}
