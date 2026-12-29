import Joi from 'joi';
import { activityDatabaseSettings, databaseSettings } from './database';
export const envFile = process.env.NODE_ENV === 'production' ? 'production.env' : '.env';
export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(4000),
  DB_HOST: Joi.string().allow('').default(''),
  DB_PORT: Joi.number().port().optional(),
  DB_NAME: Joi.string().allow('').default(''),
  DB_USER: Joi.string().allow('').default(''),
  DB_PASSWORD: Joi.string().allow('').optional(),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .allow('')
    .optional(),
  DB_SSL: Joi.boolean().default(false),
  JWT_SECRET: Joi.string().min(48).required(),
  JWT_ISSUER: Joi.string().default('nexus-api'),
  JWT_AUDIENCE: Joi.string().default('nexus-web'),
  JWT_TTL_SECONDS: Joi.number().integer().min(60).max(60 * 60 * 24 * 30).default(60 * 60 * 24 * 30),
  REFRESH_TTL_SECONDS: Joi.number().integer().min(3600).max(60 * 60 * 24 * 90).default(60 * 60 * 24 * 90),
  CORS_ORIGINS: Joi.string().required(),
  TENANT_DOMAIN: Joi.string().allow('').default(''),
  TRUSTED_PROXY_CIDRS: Joi.string().allow('').default(''),
  SUPERADMIN_EMAIL: Joi.string().email({ tlds: { allow: false } }).allow('').default(''),
  CENTRAL_ADMIN_SUPABASE_URL: Joi.string().uri({ scheme: ['http', 'https'] }).allow('').default(''),
  CENTRAL_ADMIN_SUPABASE_SERVICE_KEY: Joi.string().allow('').default(''),
  OPENAI_API_KEY: Joi.string().allow('').default(''),
  GOOGLE_CLIENT_ID: Joi.string().allow('').default(''),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').default(''),
  LOG_DB_HOST: Joi.string().allow('').default(''),
  LOG_DB_PORT: Joi.number().port().optional(),
  LOG_DB_NAME: Joi.string().allow('').default('nexus_activity'),
  LOG_DB_USER: Joi.string().allow('').default(''),
  LOG_DB_PASSWORD: Joi.string().allow('').optional(),
  LOG_DB_SSL: Joi.boolean().optional(),
  RESEND_API_KEY: Joi.string().allow('').default(''),
  RESEND_FROM_EMAIL: Joi.string().allow('').default(''),
  EMAIL_FROM: Joi.string().allow('').default(''),
  APP_BASE_URL: Joi.string().uri({ scheme: ['http', 'https'] }).default('http://localhost:3000'),
}).unknown(true);
export function validateEnvironment(input: Record<string, unknown>) {
  const { value, error } = environmentSchema.validate(input, { abortEarly: false });
  if (error)
    throw new Error(`Invalid environment: ${error.details.map((d) => d.message).join('; ')}`);
  const result = value as Record<string, unknown>;
  const origins = String(result.CORS_ORIGINS).split(',');
  for (const origin of origins) {
    const url = new URL(origin.trim());
    if (url.origin !== origin.trim() || !['http:', 'https:'].includes(url.protocol))
      throw new Error('CORS_ORIGINS must contain exact HTTP origins');
    if (result.NODE_ENV === 'production' && url.protocol !== 'https:')
      throw new Error('Production origins must use HTTPS');
  }
  if (String(result.JWT_SECRET).includes('REPLACE'))
    throw new Error('Replace the placeholder JWT secret');
  if (result.SUPERADMIN_EMAIL) result.SUPERADMIN_EMAIL = String(result.SUPERADMIN_EMAIL).trim().toLowerCase();
  const database = databaseSettings(result);
  result.DB_HOST = database.host;
  result.DB_PORT = database.port;
  result.DB_NAME = database.database;
  result.DB_USER = database.username;
  result.DB_PASSWORD = database.password;
  const activity = activityDatabaseSettings(result);
  result.LOG_DB_HOST = activity.host;
  result.LOG_DB_PORT = activity.port;
  result.LOG_DB_NAME = activity.database;
  result.LOG_DB_USER = activity.username;
  result.LOG_DB_PASSWORD = activity.password;
  return result;
}
