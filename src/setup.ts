import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import helmet from 'helmet';
import { json, Request, Response, NextFunction } from 'express';
import { ResponseInterceptor } from './common/response';
export function setup(app: INestApplication) {
  const config = app.get(ConfigService);
  app.use(helmet());
  app.use((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
    req.requestId = randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(json({ limit: '16kb' }));
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: String(config.getOrThrow('CORS_ORIGINS'))
      .split(',')
      .map((s) => s.trim()),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
    exposedHeaders: ['X-Request-Id'],
    credentials: false,
  });
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.enableShutdownHooks();
}
