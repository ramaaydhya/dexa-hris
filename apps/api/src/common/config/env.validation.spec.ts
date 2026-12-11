import { ConfigService } from '@nestjs/config';
import {
  getRequiredBooleanConfig,
  getRequiredConfig,
  getRequiredNumberConfig,
  REQUIRED_ENV_KEYS,
  validateEnv,
} from './env.validation';

const VALID_ENV: Record<string, string> = {
  DATABASE_URL: 'postgresql://dexahris:dexahris_secret@localhost:5432/dexahris?schema=public',
  PORT: '3000',
  NODE_ENV: 'development',
  APP_TIMEZONE: 'Asia/Jakarta',
  JWT_ACCESS_SECRET: 'change-me-access-secret-min-32-chars-dev',
  JWT_REFRESH_SECRET: 'change-me-refresh-secret-min-32-chars-dev',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  COOKIE_SECURE: 'false',
  UPLOAD_DIR: './uploads',
  MAX_UPLOAD_SIZE_MB: '5',
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('env.validation', () => {
  it('accepts a complete, valid environment configuration', () => {
    expect(validateEnv({ ...VALID_ENV })).toEqual(VALID_ENV);
  });

  it.each(REQUIRED_ENV_KEYS)('throws when required env var %s is missing or blank', (key) => {
    const missing = { ...VALID_ENV };
    delete missing[key];
    expect(() => validateEnv(missing)).toThrow(`Missing required environment variable: ${key}`);

    const blank = { ...VALID_ENV, [key]: '   ' };
    expect(() => validateEnv(blank)).toThrow(`Missing required environment variable: ${key}`);
  });

  it('rejects invalid PORT, MAX_UPLOAD_SIZE_MB, COOKIE_SECURE, APP_TIMEZONE, and JWT durations', () => {
    expect(() => validateEnv({ ...VALID_ENV, PORT: 'abc' })).toThrow('PORT must be a positive integer');
    expect(() => validateEnv({ ...VALID_ENV, MAX_UPLOAD_SIZE_MB: '0' })).toThrow(
      'MAX_UPLOAD_SIZE_MB must be a positive number',
    );
    expect(() => validateEnv({ ...VALID_ENV, COOKIE_SECURE: 'yes' })).toThrow(
      'COOKIE_SECURE must be "true" or "false"',
    );
    expect(() => validateEnv({ ...VALID_ENV, APP_TIMEZONE: 'Not/A_Timezone' })).toThrow(
      'APP_TIMEZONE must be a valid IANA timezone',
    );
    expect(() => validateEnv({ ...VALID_ENV, JWT_ACCESS_EXPIRES_IN: '15min' })).toThrow(
      'JWT_ACCESS_EXPIRES_IN must match',
    );
  });

  it('throws in getRequired* helpers instead of returning fallback defaults', () => {
    const emptyConfig = { get: () => undefined } as unknown as ConfigService;

    expect(() => getRequiredConfig(emptyConfig, 'APP_TIMEZONE')).toThrow(
      'Missing required environment variable: APP_TIMEZONE',
    );
    expect(() => getRequiredNumberConfig(emptyConfig, 'PORT')).toThrow(
      'Missing required environment variable: PORT',
    );
    expect(() => getRequiredBooleanConfig(emptyConfig, 'COOKIE_SECURE')).toThrow(
      'Missing required environment variable: COOKIE_SECURE',
    );
  });
});
