import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { ApiErrorDetail } from '../http/api-response';

function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): ApiErrorDetail[] {
  const details: ApiErrorDetail[] = [];

  for (const err of errors) {
    const field = parentPath ? `${parentPath}.${err.property}` : err.property;
    if (err.constraints) {
      details.push({
        field,
        messages: Object.values(err.constraints),
      });
    }
    if (err.children && err.children.length > 0) {
      details.push(...flattenValidationErrors(err.children, field));
    }
  }

  return details;
}

export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors: ValidationError[]) => {
      const details = flattenValidationErrors(errors);
      const flatMessages = details.flatMap((d) => d.messages);
      return new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: flatMessages.length > 0 ? flatMessages.join(', ') : 'Validasi permintaan gagal.',
        details,
      });
    },
  });
}
