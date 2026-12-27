"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultLocale = exports.supportedLocales = void 0;
exports.resolveLocale = resolveLocale;
exports.translate = translate;
exports.supportedLocales = ['en', 'fa', 'ar'];
exports.defaultLocale = 'fa';
const catalogs = {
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
        EMAIL_TAKEN: 'An account with this email already exists',
        INVALID_ACCESS_KEY: 'Invalid access key',
        ACCESS_KEY_UNUSED: 'This access key cannot create a brand',
        ACCESS_KEY_REDEEMED: 'This access key has already been redeemed',
        ACCESS_KEY_REVOKED: 'This access key has been revoked',
        ACCESS_KEY_INACTIVE: 'This access key is not active',
        ACCESS_KEY_EXPIRED: 'This access key has expired',
        ACCESS_KEY_EMAIL: 'This access key is assigned to another email address',
        ACCESS_KEY_CONFIGURATION: 'This access key is not configured for redemption',
        PLAN_INACTIVE: 'The selected plan is not active',
        PLAN_TAKEN: 'A plan with this name already exists',
        BRAND_FORBIDDEN: 'You do not have access to this brand',
        ENTITLEMENT_INACTIVE: 'This brand does not have an active entitlement',
        INTAKE_LOCKED: 'This questionnaire is already submitted',
        INTAKE_INCOMPLETE: 'Answer every question before submitting',
        BRAIN_INACTIVE: 'This brand brain is not active',
        DEMO_REQUEST_PENDING: 'You already have a pending demo request. Our team will reach out shortly.',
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
        EMAIL_TAKEN: 'حسابی با این ایمیل وجود دارد',
        INVALID_ACCESS_KEY: 'کلید دسترسی نامعتبر است',
        ACCESS_KEY_UNUSED: 'این کلید دسترسی نمی‌تواند برند بسازد',
        ACCESS_KEY_REDEEMED: 'این کلید دسترسی قبلاً استفاده شده است',
        ACCESS_KEY_REVOKED: 'این کلید دسترسی لغو شده است',
        ACCESS_KEY_INACTIVE: 'این کلید دسترسی فعال نیست',
        ACCESS_KEY_EXPIRED: 'این کلید دسترسی منقضی شده است',
        ACCESS_KEY_EMAIL: 'این کلید دسترسی برای ایمیل دیگری است',
        ACCESS_KEY_CONFIGURATION: 'این کلید دسترسی برای استفاده تنظیم نشده است',
        PLAN_INACTIVE: 'طرح انتخاب‌شده فعال نیست',
        PLAN_TAKEN: 'طرحی با این نام وجود دارد',
        BRAND_FORBIDDEN: 'به این برند دسترسی ندارید',
        ENTITLEMENT_INACTIVE: 'این برند دسترسی فعال ندارد',
        INTAKE_LOCKED: 'این پرسشنامه قبلاً ارسال شده است',
        INTAKE_INCOMPLETE: 'پیش از ارسال به همه پرسش‌ها پاسخ دهید',
        BRAIN_INACTIVE: 'مغز برند فعال نیست',
        DEMO_REQUEST_PENDING: 'یک درخواست دموی در انتظار دارید. تیم ما به‌زودی با شما تماس می‌گیرد.',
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
        EMAIL_TAKEN: 'يوجد حساب بهذا البريد بالفعل',
        INVALID_ACCESS_KEY: 'مفتاح الوصول غير صالح',
        ACCESS_KEY_UNUSED: 'لا يمكن لهذا المفتاح إنشاء علامة',
        ACCESS_KEY_REDEEMED: 'تم استخدام مفتاح الوصول هذا من قبل',
        ACCESS_KEY_REVOKED: 'تم إبطال مفتاح الوصول هذا',
        ACCESS_KEY_INACTIVE: 'مفتاح الوصول هذا غير نشط',
        ACCESS_KEY_EXPIRED: 'انتهت صلاحية مفتاح الوصول هذا',
        ACCESS_KEY_EMAIL: 'مفتاح الوصول هذا مخصص لبريد آخر',
        ACCESS_KEY_CONFIGURATION: 'مفتاح الوصول هذا غير مهيأ للاستخدام',
        PLAN_INACTIVE: 'الخطة المحددة غير نشطة',
        PLAN_TAKEN: 'توجد خطة بهذا الاسم',
        BRAND_FORBIDDEN: 'ليست لديك صلاحية الوصول إلى هذه العلامة',
        ENTITLEMENT_INACTIVE: 'هذه العلامة لا تملك استحقاقًا نشطًا',
        INTAKE_LOCKED: 'تم إرسال هذا الاستبيان من قبل',
        INTAKE_INCOMPLETE: 'أجب عن كل الأسئلة قبل الإرسال',
        BRAIN_INACTIVE: 'عقل العلامة غير نشط',
        DEMO_REQUEST_PENDING: 'لديك طلب عرض توضيحي قيد الانتظار. سيتواصل فريقنا معك قريبًا.',
    },
};
function resolveLocale(header) {
    if (!header)
        return exports.defaultLocale;
    const preferred = header
        .split(',')
        .map((part) => part.trim().split(';')[0]?.toLowerCase())
        .filter(Boolean);
    for (const tag of preferred) {
        const base = tag.slice(0, 2);
        if (exports.supportedLocales.includes(base))
            return base;
    }
    return exports.defaultLocale;
}
function translate(locale, key, fallback) {
    return catalogs[locale][key] ?? catalogs.en[key] ?? fallback ?? key;
}
//# sourceMappingURL=messages.js.map