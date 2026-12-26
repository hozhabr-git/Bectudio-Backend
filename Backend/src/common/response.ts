import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { map } from 'rxjs';
import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import type { Pagination, ResponseMeta } from '../contracts';
import type { AuthRequest } from './auth.decorators';
import { I18nService } from '../i18n/i18n.service';

export class PageResult<T> {
  constructor(
    public readonly items: T[],
    public readonly pagination: Pagination,
  ) {}
}

export function paginationMeta(page: number, limit: number, total: number): Pagination {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    hasNextPage: page * limit < total,
    hasPreviousPage: page > 1,
  };
}

function meta(request: AuthRequest, pagination: Pagination | null = null): ResponseMeta {
  return {
    requestId: request.requestId ?? randomUUID(),
    timestamp: new Date().toISOString(),
    pagination,
  };
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    return next.handle().pipe(
      map((data) => ({
        success: true,
        data: data instanceof PageResult ? data.items : (data ?? null),
        error: null,
        meta: meta(request, data instanceof PageResult ? data.pagination : null),
      })),
    );
  }
}

@Catch()
@Injectable()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly i18n: I18nService) {}

  catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp(),
      request = context.getRequest<AuthRequest>(),
      response = context.getResponse<Response>();
    const parserType = error && typeof error === 'object' && 'type' in error ? error.type : null;
    const parserStatus =
      parserType === 'entity.parse.failed' ? 400 : parserType === 'entity.too.large' ? 413 : null;
    const status = error instanceof HttpException ? error.getStatus() : (parserStatus ?? 500);
    const body =
      error instanceof HttpException
        ? error.getResponse()
        : parserStatus === 400
          ? 'Invalid JSON'
          : parserStatus === 413
            ? 'Request body too large'
            : null;
    const raw =
      typeof body === 'string'
        ? body
        : body && typeof body === 'object' && 'message' in body
          ? body.message
          : 'Internal server error';
    const code =
      (
        {
          400: 'VALIDATION_ERROR',
          401: 'UNAUTHORIZED',
          403: 'FORBIDDEN',
          404: 'NOT_FOUND',
          409: 'CONFLICT',
          413: 'PAYLOAD_TOO_LARGE',
          415: 'UNSUPPORTED_MEDIA_TYPE',
          429: 'RATE_LIMITED',
        } as Record<number, string>
      )[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

    let messageKey = code;
    const english = Array.isArray(raw) ? '' : String(raw);
    if (english.includes('Invalid email or password')) messageKey = 'INVALID_CREDENTIALS';
    if (english.includes('Google sign-in is not configured')) messageKey = 'GOOGLE_UNAVAILABLE';
    if (english.includes('Invalid Google credential')) messageKey = 'GOOGLE_INVALID';
    if (english === 'Invalid JSON') messageKey = 'INVALID_JSON';
    if (english === 'Request body too large') messageKey = 'PAYLOAD_TOO_LARGE';
    if (english === 'JSON required') messageKey = 'UNSUPPORTED_MEDIA_TYPE';
    if (english === 'Insufficient permissions') messageKey = 'FORBIDDEN';
    if (english === 'Authentication required' || english.includes('expired session') || english.includes('Session revoked') || english.includes('refresh token'))
      messageKey = 'UNAUTHORIZED';
    if (english.includes('email already exists')) messageKey = 'EMAIL_TAKEN';
    if (english === 'Invalid access key') messageKey = 'INVALID_ACCESS_KEY';
    if (english.includes('cannot create a brand')) messageKey = 'ACCESS_KEY_UNUSED';
    if (english.includes('already been redeemed')) messageKey = 'ACCESS_KEY_REDEEMED';
    if (english.includes('has been revoked')) messageKey = 'ACCESS_KEY_REVOKED';
    if (english.includes('is not active') && english.includes('access key')) messageKey = 'ACCESS_KEY_INACTIVE';
    if (english.includes('has expired')) messageKey = 'ACCESS_KEY_EXPIRED';
    if (english.includes('another email')) messageKey = 'ACCESS_KEY_EMAIL';
    if (english.includes('not configured for redemption')) messageKey = 'ACCESS_KEY_CONFIGURATION';
    if (english.includes('plan is not active')) messageKey = 'PLAN_INACTIVE';
    if (english.includes('plan with this name')) messageKey = 'PLAN_TAKEN';
    if (english.includes('do not have access to this brand')) messageKey = 'BRAND_FORBIDDEN';
    if (english.includes('active entitlement')) messageKey = 'ENTITLEMENT_INACTIVE';
    if (english.includes('already submitted')) messageKey = 'INTAKE_LOCKED';
    if (english.includes('Answer every question')) messageKey = 'INTAKE_INCOMPLETE';
    if (english.includes('brand brain is not active')) messageKey = 'BRAIN_INACTIVE';
    if (english.includes('pending demo request')) messageKey = 'DEMO_REQUEST_PENDING';

    if (status >= 500)
      this.logger.error({
        requestId: request.requestId,
        message: error instanceof Error ? error.message : 'Unknown error',
      });

    response.status(status).json({
      success: false,
      data: null,
      error: {
        code,
        message:
          status >= 500
            ? this.i18n.t(request, 'INTERNAL_ERROR')
            : Array.isArray(raw)
              ? this.i18n.t(request, 'VALIDATION_ERROR')
              : this.i18n.t(request, messageKey, english),
        ...(Array.isArray(raw) ? { details: raw } : {}),
      },
      meta: meta(request),
    });
  }
}
