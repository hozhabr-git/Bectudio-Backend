import Joi from 'joi';
export const envFile = process.env.NODE_ENV === 'production' ? 'production.env' : '.env';
export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(4000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),
  DB_SSL: Joi.boolean().default(false),
  JWT_SECRET: Joi.string().min(48).required(),
  JWT_ISSUER: Joi.string().default('nexus-api'),
  JWT_AUDIENCE: Joi.string().default('nexus-web'),
  JWT_TTL_SECONDS: Joi.number().integer().min(60).max(3600).default(900),
  CORS_ORIGINS: Joi.string().required(),
  GOOGLE_CLIENT_ID: Joi.string().allow('').default(''),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').default(''),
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
  return result;
}
