import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaginationMetaDto {
  @ApiProperty({ example: 1, minimum: 1 })
  page!: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 100 })
  limit!: number;

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ example: 5 })
  totalPages!: number;
}

export class ApiErrorDetailDto {
  @ApiProperty({ example: 'email' })
  field!: string;

  @ApiProperty({ type: [String], example: ['Format email tidak valid.'] })
  messages!: string[];
}

export class ApiErrorBodyDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({
    example: 'VALIDATION_ERROR',
    enum: [
      'VALIDATION_ERROR',
      'BAD_REQUEST',
      'UNAUTHORIZED',
      'FORBIDDEN',
      'NOT_FOUND',
      'CONFLICT',
      'PAYLOAD_TOO_LARGE',
      'DATABASE_ERROR',
      'INTERNAL_SERVER_ERROR',
    ],
  })
  code!: string;

  @ApiProperty({ example: 'Format email tidak valid.' })
  message!: string;

  @ApiPropertyOptional({ type: [ApiErrorDetailDto] })
  details?: ApiErrorDetailDto[];
}

export class ApiErrorResponseDto {
  @ApiProperty({ example: false })
  success!: false;

  @ApiProperty({ type: ApiErrorBodyDto })
  error!: ApiErrorBodyDto;

  @ApiProperty({ example: '/api/auth/login' })
  path!: string;

  @ApiProperty({ example: '2026-12-08T01:30:00.000Z', format: 'date-time' })
  timestamp!: string;
}

export class DepartmentSummaryDto {
  @ApiProperty({ format: 'uuid', example: 'a1b2c3d4-e5f6-4789-abcd-ef0123456789' })
  id!: string;

  @ApiProperty({ example: 'ENG' })
  code!: string;

  @ApiProperty({ example: 'Engineering' })
  name!: string;
}
