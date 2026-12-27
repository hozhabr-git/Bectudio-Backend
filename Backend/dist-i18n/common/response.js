"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ApiExceptionFilter_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiExceptionFilter = exports.ResponseInterceptor = exports.PageResult = void 0;
exports.paginationMeta = paginationMeta;
const common_1 = require("@nestjs/common");
const rxjs_1 = require("rxjs");
const node_crypto_1 = require("node:crypto");
const i18n_service_1 = require("../i18n/i18n.service");
class PageResult {
    items;
    pagination;
    constructor(items, pagination) {
        this.items = items;
        this.pagination = pagination;
    }
}
exports.PageResult = PageResult;
function paginationMeta(page, limit, total) {
    return {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
    };
}
function meta(request, pagination = null) {
    return {
        requestId: request.requestId ?? (0, node_crypto_1.randomUUID)(),
        timestamp: new Date().toISOString(),
        pagination,
    };
}
let ResponseInterceptor = class ResponseInterceptor {
    intercept(context, next) {
        const request = context.switchToHttp().getRequest();
        return next.handle().pipe((0, rxjs_1.map)((data) => ({
            success: true,
            data: data instanceof PageResult ? data.items : (data ?? null),
            error: null,
            meta: meta(request, data instanceof PageResult ? data.pagination : null),
        })));
    }
};
exports.ResponseInterceptor = ResponseInterceptor;
exports.ResponseInterceptor = ResponseInterceptor = __decorate([
    (0, common_1.Injectable)()
], ResponseInterceptor);
let ApiExceptionFilter = ApiExceptionFilter_1 = class ApiExceptionFilter {
    i18n;
    logger = new common_1.Logger(ApiExceptionFilter_1.name);
    constructor(i18n) {
        this.i18n = i18n;
    }
    catch(error, host) {
        const context = host.switchToHttp(), request = context.getRequest(), response = context.getResponse();
        const parserType = error && typeof error === 'object' && 'type' in error ? error.type : null;
        const parserStatus = parserType === 'entity.parse.failed' ? 400 : parserType === 'entity.too.large' ? 413 : null;
        const status = error instanceof common_1.HttpException ? error.getStatus() : (parserStatus ?? 500);
        const body = error instanceof common_1.HttpException
            ? error.getResponse()
            : parserStatus === 400
                ? 'Invalid JSON'
                : parserStatus === 413
                    ? 'Request body too large'
                    : null;
        const raw = typeof body === 'string'
            ? body
            : body && typeof body === 'object' && 'message' in body
                ? body.message
                : 'Internal server error';
        const code = {
            400: 'VALIDATION_ERROR',
            401: 'UNAUTHORIZED',
            403: 'FORBIDDEN',
            404: 'NOT_FOUND',
            409: 'CONFLICT',
            413: 'PAYLOAD_TOO_LARGE',
            415: 'UNSUPPORTED_MEDIA_TYPE',
            429: 'RATE_LIMITED',
        }[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
        let messageKey = code;
        const english = Array.isArray(raw) ? '' : String(raw);
        if (english.includes('Invalid email or password'))
            messageKey = 'INVALID_CREDENTIALS';
        if (english.includes('Google sign-in is not configured'))
            messageKey = 'GOOGLE_UNAVAILABLE';
        if (english.includes('Invalid Google credential'))
            messageKey = 'GOOGLE_INVALID';
        if (english === 'Invalid JSON')
            messageKey = 'INVALID_JSON';
        if (english === 'Request body too large')
            messageKey = 'PAYLOAD_TOO_LARGE';
        if (english === 'JSON required')
            messageKey = 'UNSUPPORTED_MEDIA_TYPE';
        if (english === 'Insufficient permissions')
            messageKey = 'FORBIDDEN';
        if (english === 'Authentication required' || english.includes('expired session') || english.includes('Session revoked') || english.includes('refresh token'))
            messageKey = 'UNAUTHORIZED';
        if (english.includes('email already exists'))
            messageKey = 'EMAIL_TAKEN';
        if (english === 'Invalid access key')
            messageKey = 'INVALID_ACCESS_KEY';
        if (english.includes('cannot create a brand'))
            messageKey = 'ACCESS_KEY_UNUSED';
        if (english.includes('already been redeemed'))
            messageKey = 'ACCESS_KEY_REDEEMED';
        if (english.includes('has been revoked'))
            messageKey = 'ACCESS_KEY_REVOKED';
        if (english.includes('is not active') && english.includes('access key'))
            messageKey = 'ACCESS_KEY_INACTIVE';
        if (english.includes('has expired'))
            messageKey = 'ACCESS_KEY_EXPIRED';
        if (english.includes('another email'))
            messageKey = 'ACCESS_KEY_EMAIL';
        if (english.includes('not configured for redemption'))
            messageKey = 'ACCESS_KEY_CONFIGURATION';
        if (english.includes('plan is not active'))
            messageKey = 'PLAN_INACTIVE';
        if (english.includes('plan with this name'))
            messageKey = 'PLAN_TAKEN';
        if (english.includes('do not have access to this brand'))
            messageKey = 'BRAND_FORBIDDEN';
        if (english.includes('active entitlement'))
            messageKey = 'ENTITLEMENT_INACTIVE';
        if (english.includes('already submitted'))
            messageKey = 'INTAKE_LOCKED';
        if (english.includes('Answer every question'))
            messageKey = 'INTAKE_INCOMPLETE';
        if (english.includes('brand brain is not active'))
            messageKey = 'BRAIN_INACTIVE';
        if (english.includes('pending demo request'))
            messageKey = 'DEMO_REQUEST_PENDING';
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
                message: status >= 500
                    ? this.i18n.t(request, 'INTERNAL_ERROR')
                    : Array.isArray(raw)
                        ? this.i18n.t(request, 'VALIDATION_ERROR')
                        : this.i18n.t(request, messageKey, english),
                ...(Array.isArray(raw) ? { details: raw } : {}),
            },
            meta: meta(request),
        });
    }
};
exports.ApiExceptionFilter = ApiExceptionFilter;
exports.ApiExceptionFilter = ApiExceptionFilter = ApiExceptionFilter_1 = __decorate([
    (0, common_1.Catch)(),
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [i18n_service_1.I18nService])
], ApiExceptionFilter);
//# sourceMappingURL=response.js.map