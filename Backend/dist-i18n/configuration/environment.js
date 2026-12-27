"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.environmentSchema = exports.envFile = void 0;
exports.validateEnvironment = validateEnvironment;
const joi_1 = __importDefault(require("joi"));
const database_1 = require("./database");
exports.envFile = process.env.NODE_ENV === 'production' ? 'production.env' : '.env';
exports.environmentSchema = joi_1.default.object({
    NODE_ENV: joi_1.default.string().valid('development', 'test', 'production').default('development'),
    PORT: joi_1.default.number().port().default(4000),
    DB_HOST: joi_1.default.string().allow('').default(''),
    DB_PORT: joi_1.default.number().port().optional(),
    DB_NAME: joi_1.default.string().allow('').default(''),
    DB_USER: joi_1.default.string().allow('').default(''),
    DB_PASSWORD: joi_1.default.string().allow('').optional(),
    DATABASE_URL: joi_1.default.string()
        .uri({ scheme: ['postgres', 'postgresql'] })
        .allow('')
        .optional(),
    DB_SSL: joi_1.default.boolean().default(false),
    JWT_SECRET: joi_1.default.string().min(48).required(),
    JWT_ISSUER: joi_1.default.string().default('nexus-api'),
    JWT_AUDIENCE: joi_1.default.string().default('nexus-web'),
    JWT_TTL_SECONDS: joi_1.default.number().integer().min(60).max(3600).default(900),
    REFRESH_TTL_SECONDS: joi_1.default.number().integer().min(3600).max(60 * 60 * 24 * 30).default(60 * 60 * 24 * 14),
    CORS_ORIGINS: joi_1.default.string().required(),
    TENANT_DOMAIN: joi_1.default.string().allow('').default(''),
    SUPERADMIN_EMAIL: joi_1.default.string().email({ tlds: { allow: false } }).allow('').default(''),
    OPENAI_API_KEY: joi_1.default.string().allow('').default(''),
    GOOGLE_CLIENT_ID: joi_1.default.string().allow('').default(''),
    GOOGLE_CLIENT_SECRET: joi_1.default.string().allow('').default(''),
    LOG_DB_HOST: joi_1.default.string().allow('').default(''),
    LOG_DB_PORT: joi_1.default.number().port().optional(),
    LOG_DB_NAME: joi_1.default.string().allow('').default('nexus_activity'),
    LOG_DB_USER: joi_1.default.string().allow('').default(''),
    LOG_DB_PASSWORD: joi_1.default.string().allow('').optional(),
    LOG_DB_SSL: joi_1.default.boolean().optional(),
    RESEND_API_KEY: joi_1.default.string().allow('').default(''),
    RESEND_FROM_EMAIL: joi_1.default.string().allow('').default(''),
    EMAIL_FROM: joi_1.default.string().allow('').default(''),
    APP_BASE_URL: joi_1.default.string().uri({ scheme: ['http', 'https'] }).default('http://localhost:3000'),
}).unknown(true);
function validateEnvironment(input) {
    const { value, error } = exports.environmentSchema.validate(input, { abortEarly: false });
    if (error)
        throw new Error(`Invalid environment: ${error.details.map((d) => d.message).join('; ')}`);
    const result = value;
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
    if (result.SUPERADMIN_EMAIL)
        result.SUPERADMIN_EMAIL = String(result.SUPERADMIN_EMAIL).trim().toLowerCase();
    const database = (0, database_1.databaseSettings)(result);
    result.DB_HOST = database.host;
    result.DB_PORT = database.port;
    result.DB_NAME = database.database;
    result.DB_USER = database.username;
    result.DB_PASSWORD = database.password;
    const activity = (0, database_1.activityDatabaseSettings)(result);
    result.LOG_DB_HOST = activity.host;
    result.LOG_DB_PORT = activity.port;
    result.LOG_DB_NAME = activity.database;
    result.LOG_DB_USER = activity.username;
    result.LOG_DB_PASSWORD = activity.password;
    return result;
}
//# sourceMappingURL=environment.js.map