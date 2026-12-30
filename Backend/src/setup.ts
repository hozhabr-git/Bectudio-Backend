import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import helmet from 'helmet';
import { json, Request, Response, NextFunction } from 'express';
import { ResponseInterceptor } from './common/response';

function tenantOrigin(origin: string | undefined, tenantDomain: string, production: boolean) {
  if (!origin || !tenantDomain) return false;
  try {
    const url = new URL(origin);
    const secure = url.protocol === 'https:' || (!production && url.protocol === 'http:');
    const host = url.hostname.toLowerCase();
    return secure && (host === tenantDomain || host.endsWith(`.${tenantDomain}`));
  } catch {
    return false;
  }
}

export function setup(app: INestApplication) {
  const config = app.get(ConfigService);
  // Only explicitly configured proxy networks may supply client IPs. The
  // public Nginx edge replaces X-Forwarded-For instead of appending to it.
  const trustedProxies = String(config.get('TRUSTED_PROXY_CIDRS') ?? '')
    .split(',').map(value => value.trim()).filter(Boolean);
  if (trustedProxies.length) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustedProxies);
  }
  app.use(
    helmet({
      // The app on port 3000 reads these JSON responses in the browser.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
    req.requestId = randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/v1/internal/platform', json({ limit: '150mb' }));
  app.use(json({ limit: '1mb' }));
  app.setGlobalPrefix('api/v1');
  const configuredOrigins = String(config.getOrThrow('CORS_ORIGINS'))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const tenantDomain = String(config.get('TENANT_DOMAIN') ?? '').trim().toLowerCase();
  const production = config.get('NODE_ENV') === 'production';
  app.enableCors({
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      const local = !production && (!origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
      callback(null, local || configuredOrigins.includes(origin ?? '') || tenantOrigin(origin, tenantDomain, production));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language', 'X-Brand-Id'],
    exposedHeaders: ['X-Request-Id'],
    credentials: false,
  });
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.enableShutdownHooks();
}
