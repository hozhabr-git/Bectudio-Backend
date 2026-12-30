// Save an already-empty Kondor answer; Nazari is inspected without saving.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
(async () => {
  const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const tenant of ['kondor', 'nazari']) for (const width of [1440, 390]) {
      const session = sessions.find(s => s.tenant === tenant && !s.admin);
      assert.ok(session);
      const origin = `https://${tenant}.bextudio.com`;
      const context = await browser.newContext({ viewport: { width, height: 1000 } });
      await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }, { name: 'bextudio_locale', value: 'fa', url: origin }]);
      const page = await context.newPage();
      const unexpected = [], errors = [];
      await page.route('**/api/**', async route => {
        const r = route.request();
        if (['POST', 'PATCH', 'DELETE'].includes(r.method())) {
          const body = r.postDataJSON();
          if (tenant !== 'kondor' || r.method() !== 'PATCH' || !r.url().endsWith('/api/brain/answers') || body.value !== '' || body.expectedText !== '') {
            unexpected.push(r.url()); return route.abort();
          }
        }
        return route.continue();
      });
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin + '/integrated-brand-brain/brand-brain', { waitUntil: 'networkidle' });
      await page.locator(`.bw-cell-number.${tenant === 'kondor' ? 'unanswered' : 'answered'}`).first().click();
      const dialog = page.getByRole('dialog');
      const details = dialog.locator('details').first();
      if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
      const input = dialog.getByRole('textbox');
      if (tenant === 'nazari') await dialog.getByRole('button', { name: 'پاک کردن پیش‌نویس' }).click();
      await expect(input).toHaveValue('');
      const send = dialog.getByRole('button', { name: 'ارسال و اجرای دستور', exact: true });
      await expect(send).toBeEnabled();
      if (tenant === 'kondor') {
        const saved = page.waitForResponse(r => r.url().endsWith('/api/brain/answers') && r.request().method() === 'PATCH');
        await send.click();
        assert.equal((await saved).status(), 200);
        await expect(dialog.getByText('پاسخ خالی ذخیره شد.', { exact: true })).toBeVisible();
        await expect(input).toHaveValue('');
      }
      assert.deepEqual(unexpected, []);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ tenant, width, emptySendEnabled: true, emptySaveVerified: tenant === 'kondor' }));
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
