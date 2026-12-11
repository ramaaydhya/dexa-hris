export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorDetail {
  field: string;
  messages: string[];
}

export interface ApiSuccessEnvelope<T, M = undefined> {
  success: true;
  message: string;
  data: T;
  meta?: M;
  timestamp: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    statusCode: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  path: string;
  timestamp: string;
}

export class ApiPayload<T, M = undefined> {
  constructor(
    public readonly data: T,
    public readonly options: { message?: string; meta?: M } = {},
  ) {}

  static ok<T>(data: T, message?: string): ApiPayload<T> {
    return new ApiPayload(data, { message });
  }

  static paginated<T>(
    items: T[],
    meta: PaginationMeta,
    message?: string,
  ): ApiPayload<T[], PaginationMeta> {
    return new ApiPayload(items, { message, meta });
  }

  static message(message: string): ApiPayload<null> {
    return new ApiPayload(null, { message });
  }
}
