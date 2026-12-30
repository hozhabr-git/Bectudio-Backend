import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

/** Server-to-server API. This credential must never be exposed in a browser. */
@Injectable()
export class InternalServiceGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const expected = process.env.INTERNAL_BACKEND_TOKEN ?? '';
    const supplied = request.headers['x-internal-service-token'];
    if (expected.length < 32 || typeof supplied !== 'string' || Buffer.byteLength(supplied) !== Buffer.byteLength(expected)
      || !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) throw new UnauthorizedException();
    return true;
  }
}
