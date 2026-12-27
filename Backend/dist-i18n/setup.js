"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setup = setup;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const node_crypto_1 = require("node:crypto");
const helmet_1 = __importDefault(require("helmet"));
const express_1 = require("express");
const response_1 = require("./common/response");
function tenantOrigin(origin, tenantDomain, production) {
    if (!origin || !tenantDomain)
        return false;
    try {
        const url = new URL(origin);
        const secure = url.protocol === 'https:' || (!production && url.protocol === 'http:');
        const host = url.hostname.toLowerCase();
        return secure && (host === tenantDomain || host.endsWith(`.${tenantDomain}`));
    }
    catch {
        return false;
    }
}
function setup(app) {
    const config = app.get(config_1.ConfigService);
    app.use((0, helmet_1.default)({
        // The app on port 3000 reads these JSON responses in the browser.
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    app.use((req, res, next) => {
        req.requestId = (0, node_crypto_1.randomUUID)();
        res.setHeader('X-Request-Id', req.requestId);
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
    app.use((0, express_1.json)({ limit: '1mb' }));
    app.setGlobalPrefix('api/v1');
    const configuredOrigins = String(config.getOrThrow('CORS_ORIGINS'))
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    const tenantDomain = String(config.get('TENANT_DOMAIN') ?? '').trim().toLowerCase();
    const production = config.get('NODE_ENV') === 'production';
    app.enableCors({
        origin: (origin, callback) => {
            const local = !production && (!origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
            callback(null, local || configuredOrigins.includes(origin ?? '') || tenantOrigin(origin, tenantDomain, production));
        },
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Brand-Id'],
        exposedHeaders: ['X-Request-Id'],
        credentials: false,
    });
    app.useGlobalPipes(new common_1.ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    app.useGlobalInterceptors(new response_1.ResponseInterceptor());
    app.enableShutdownHooks();
}
//# sourceMappingURL=setup.js.map