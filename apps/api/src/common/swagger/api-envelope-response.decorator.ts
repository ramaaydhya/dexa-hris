import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { ApiErrorResponseDto, PaginationMetaDto } from '../dto/api-response.dto';

interface SuccessResponseOptions {
  type: Type<unknown>;
  status?: number;
  isArray?: boolean;
  description?: string;
  messageExample?: string;
}

export function ApiSuccessResponse(options: SuccessResponseOptions) {
  const {
    type,
    status = HttpStatus.OK,
    isArray = false,
    description = 'Request processed successfully.',
    messageExample = 'OK',
  } = options;

  return applyDecorators(
    ApiExtraModels(type),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', 'timestamp'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: messageExample },
          data: isArray
            ? { type: 'array', items: { $ref: getSchemaPath(type) } }
            : { $ref: getSchemaPath(type) },
          timestamp: {
            type: 'string',
            format: 'date-time',
            example: '2026-12-08T01:30:00.000Z',
          },
        },
      },
    }),
  );
}

interface PaginatedResponseOptions {
  type: Type<unknown>;
  description?: string;
}

export function ApiPaginatedResponse(options: PaginatedResponseOptions) {
  const { type, description = 'Paginated list retrieved successfully.' } = options;

  return applyDecorators(
    ApiExtraModels(type, PaginationMetaDto),
    ApiResponse({
      status: HttpStatus.OK,
      description,
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', 'meta', 'timestamp'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'OK' },
          data: {
            type: 'array',
            items: { $ref: getSchemaPath(type) },
          },
          meta: { $ref: getSchemaPath(PaginationMetaDto) },
          timestamp: {
            type: 'string',
            format: 'date-time',
            example: '2026-12-08T01:30:00.000Z',
          },
        },
      },
    }),
  );
}

interface MessageResponseOptions {
  status?: number;
  description?: string;
  messageExample: string;
}

export function ApiMessageResponse(options: MessageResponseOptions) {
  const {
    status = HttpStatus.OK,
    description = 'Operation completed successfully.',
    messageExample,
  } = options;

  return applyDecorators(
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', 'timestamp'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: messageExample },
          data: { type: 'object', nullable: true, example: null },
          timestamp: {
            type: 'string',
            format: 'date-time',
            example: '2026-12-08T01:30:00.000Z',
          },
        },
      },
    }),
  );
}

const ERROR_DESCRIPTIONS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Invalid request or input validation failed.',
  [HttpStatus.UNAUTHORIZED]: 'Unauthenticated or invalid session/credentials.',
  [HttpStatus.FORBIDDEN]: 'Access denied (insufficient role or ownership).',
  [HttpStatus.NOT_FOUND]: 'Resource not found.',
  [HttpStatus.CONFLICT]: 'Data conflict (duplicate value or business rule violation).',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'Uploaded file exceeds the maximum allowed size.',
};

export function ApiErrorResponses(...statuses: number[]) {
  return applyDecorators(
    ApiExtraModels(ApiErrorResponseDto),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description:
          ERROR_DESCRIPTIONS[status] || 'An error occurred while processing the request.',
        type: ApiErrorResponseDto,
      }),
    ),
  );
}
