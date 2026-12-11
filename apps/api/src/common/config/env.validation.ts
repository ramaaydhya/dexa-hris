import { ConfigService } from '@nestjs/config';

export const REQUIRED_ENV_KEYS = [
  'DATABASE_URL',
  'PORT',
  'NODE_ENV',
  'APP_TIMEZONE',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'JWT_ACCESS_EXPIRES_IN',
  'JWT_REFRESH_EXPIRES_IN',
  'COOKIE_SECURE',
  'UPLOAD_DIR',
  'MAX_UPLOAD_SIZE_MB',
  'CORS_ORIGIN',
] as const;

export type RequiredEnvKey = (typeof REQUIRED_ENV_KEYS)[number];

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];

  for (const key of REQUIRED_ENV_KEYS) {
    if (!readNonEmptyString(config[key])) {
      errors.push(`Missing required environment variable: ${key}`);
    }
  }

  const portRaw = readNonEmptyString(config.PORT);
  if (portRaw !== null) {
    const port = Number(portRaw);
    if (!Number.isInteger(port) || port <= 0) {
      errors.push(`Environment variable PORT must be a positive integer (received "${portRaw}")`);
    }
  }

  const maxUploadRaw = readNonEmptyString(config.MAX_UPLOAD_SIZE_MB);
  if (maxUploadRaw !== null) {
    const maxUpload = Number(maxUploadRaw);
    if (!Number.isFinite(maxUpload) || maxUpload <= 0) {
      errors.push(
        `Environment variable MAX_UPLOAD_SIZE_MB must be a positive number (received "${maxUploadRaw}")`,
      );
    }
  }

  const cookieSecureRaw = readNonEmptyString(config.COOKIE_SECURE);
  if (cookieSecureRaw !== null && cookieSecureRaw !== 'true' && cookieSecureRaw !== 'false') {
    errors.push(
      `Environment variable COOKIE_SECURE must be "true" or "false" (received "${cookieSecureRaw}")`,
    );
  }

  for (const durationKey of ['JWT_ACCESS_EXPIRES_IN', 'JWT_REFRESH_EXPIRES_IN'] as const) {
    const raw = readNonEmptyString(config[durationKey]);
    if (raw !== null && !/^[1-9]\d*[smhd]$/.test(raw)) {
      errors.push(
        `Environment variable ${durationKey} must match <positive-integer><s|m|h|d> (received "${raw}")`,
      );
    }
  }

  const timeZoneRaw = readNonEmptyString(config.APP_TIMEZONE);
  if (timeZoneRaw !== null) {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: timeZoneRaw }).format(new Date());
    } catch {
      errors.push(
        `Environment variable APP_TIMEZONE must be a valid IANA timezone (received "${timeZoneRaw}")`,
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return config;
}

export function getRequiredConfig(configService: ConfigService, key: RequiredEnvKey): string {
  const value = readNonEmptyString(configService.get<string>(key));
  if (value === null) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function getRequiredNumberConfig(configService: ConfigService, key: RequiredEnvKey): number {
  const raw = getRequiredConfig(configService, key);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${key} must be a positive number (received "${raw}")`);
  }
  return parsed;
}

export function getRequiredBooleanConfig(
  configService: ConfigService,
  key: RequiredEnvKey,
): boolean {
  const raw = getRequiredConfig(configService, key);
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  throw new Error(`Environment variable ${key} must be "true" or "false" (received "${raw}")`);
}
