export const supportedLocales = ['en', 'fa', 'ar'] as const;
export type AppLocale = (typeof supportedLocales)[number];
export const defaultLocale: AppLocale = 'en';

const catalogs: Record<AppLocale, Record<string, string>> = {
  en: {
    UNAUTHORIZED: 'Authentication required',
    FORBIDDEN: 'You do not have permission to perform this action',
    NOT_FOUND: 'Resource not found',
    VALIDATION_ERROR: 'Validation failed',
    RATE_LIMITED: 'Too many requests. Please try again later.',
    INTERNAL_ERROR: 'Internal server error',
    INVALID_CREDENTIALS: 'Invalid email or password',
    PAYLOAD_TOO_LARGE: 'Request body too large',
    UNSUPPORTED_MEDIA_TYPE: 'JSON required',
    INVALID_JSON: 'Invalid JSON',
    GOOGLE_UNAVAILABLE: 'Google sign-in is not configured',
    GOOGLE_INVALID: 'Invalid Google credential',
  },
  fa: {
    UNAUTHORIZED: 'احراز هویت لازم است',
    FORBIDDEN: 'اجازه انجام این عملیات را ندارید',
    NOT_FOUND: 'منبع یافت نشد',
    VALIDATION_ERROR: 'اعتبارسنجی ناموفق بود',
    RATE_LIMITED: 'تعداد درخواست‌ها زیاد است. بعداً دوباره تلاش کنید.',
    INTERNAL_ERROR: 'خطای داخلی سرور',
    INVALID_CREDENTIALS: 'ایمیل یا رمز عبور نادرست است',
    PAYLOAD_TOO_LARGE: 'بدنه درخواست بیش از حد بزرگ است',
    UNSUPPORTED_MEDIA_TYPE: 'JSON لازم است',
    INVALID_JSON: 'JSON نامعتبر است',
    GOOGLE_UNAVAILABLE: 'ورود با گوگل پیکربندی نشده است',
    GOOGLE_INVALID: 'اعتبارنامه گوگل نامعتبر است',
  },
  ar: {
    UNAUTHORIZED: 'المصادقة مطلوبة',
    FORBIDDEN: 'ليس لديك إذن لتنفيذ هذا الإجراء',
    NOT_FOUND: 'المورد غير موجود',
    VALIDATION_ERROR: 'فشل التحقق',
    RATE_LIMITED: 'طلبات كثيرة جدًا. حاول مرة أخرى لاحقًا.',
    INTERNAL_ERROR: 'خطأ داخلي في الخادم',
    INVALID_CREDENTIALS: 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    PAYLOAD_TOO_LARGE: 'نص الطلب كبير جدًا',
    UNSUPPORTED_MEDIA_TYPE: 'JSON مطلوب',
    INVALID_JSON: 'JSON غير صالح',
    GOOGLE_UNAVAILABLE: 'تسجيل الدخول عبر Google غير مهيأ',
    GOOGLE_INVALID: 'بيانات اعتماد Google غير صالحة',
  },
};

export function resolveLocale(header?: string | null): AppLocale {
  if (!header) return defaultLocale;
  const preferred = header
    .split(',')
    .map((part) => part.trim().split(';')[0]?.toLowerCase())
    .filter(Boolean);
  for (const tag of preferred) {
    const base = tag.slice(0, 2) as AppLocale;
    if (supportedLocales.includes(base)) return base;
  }
  return defaultLocale;
}

export function translate(locale: AppLocale, key: string, fallback?: string) {
  return catalogs[locale][key] ?? catalogs.en[key] ?? fallback ?? key;
}
