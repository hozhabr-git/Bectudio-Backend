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
var MailService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MailService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let MailService = MailService_1 = class MailService {
    config;
    logger = new common_1.Logger(MailService_1.name);
    constructor(config) {
        this.config = config;
    }
    async send(input) {
        const apiKey = this.config.get('RESEND_API_KEY')?.trim() ?? '';
        const from = this.config.get('RESEND_FROM_EMAIL')?.trim() ||
            this.config.get('EMAIL_FROM')?.trim() ||
            '';
        if (!apiKey || !from) {
            return { ok: false, id: null, message: 'Email sending is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL.' };
        }
        try {
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, html: input.html }),
            });
            const body = (await response.json().catch(() => null));
            if (!response.ok) {
                this.logger.warn(`Resend rejected a message (${response.status})`);
                return { ok: false, id: null, message: body?.message || 'The invitation email could not be sent.' };
            }
            return { ok: true, id: body?.id ?? null, message: 'Sent' };
        }
        catch (error) {
            this.logger.error('Resend request failed', error instanceof Error ? error.stack : String(error));
            return { ok: false, id: null, message: 'The invitation email could not be sent.' };
        }
    }
};
exports.MailService = MailService;
exports.MailService = MailService = MailService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], MailService);
//# sourceMappingURL=mail.service.js.map