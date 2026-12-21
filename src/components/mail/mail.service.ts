import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(input: { to: string; subject: string; text: string; html: string }) {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim() ?? '';
    const from =
      this.config.get<string>('RESEND_FROM_EMAIL')?.trim() ||
      this.config.get<string>('EMAIL_FROM')?.trim() ||
      '';
    if (!apiKey || !from) {
      return { ok: false as const, id: null, message: 'Email sending is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL.' };
    }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, html: input.html }),
      });
      const body = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
      if (!response.ok) {
        this.logger.warn(`Resend rejected a message (${response.status})`);
        return { ok: false as const, id: null, message: body?.message || 'The invitation email could not be sent.' };
      }
      return { ok: true as const, id: body?.id ?? null, message: 'Sent' };
    } catch (error) {
      this.logger.error('Resend request failed', error instanceof Error ? error.stack : String(error));
      return { ok: false as const, id: null, message: 'The invitation email could not be sent.' };
    }
  }
}
