import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { resolveLocale, translate, type AppLocale } from './messages';

@Injectable()
export class I18nService {
  localeFromRequest(request: Request): AppLocale {
    return resolveLocale(request.header('accept-language'));
  }

  t(request: Request, key: string, fallback?: string) {
    return translate(this.localeFromRequest(request), key, fallback);
  }
}
