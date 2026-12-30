// Extract a harmless text file and clear its draft; never save an answer.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
(async () => {
  const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const tenant of ['kondor', 'nazari']) {
      const session = sessions.find(s => s.tenant === tenant && !s.admin);
      assert.ok(session);
      for (const width of [1440, 390]) {
        const origin = `https://${tenant}.bextudio.com`;
        const context = await browser.newContext({ viewport: { width, height: 1000 } });
        await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }, { name: 'bextudio_locale', value: 'fa', url: origin }]);
        const page = await context.newPage();
        const writes = [], errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/api/**', async route => {
          const r = route.request();
          if (['POST', 'PATCH', 'DELETE'].includes(r.method()) && !r.url().endsWith('/extract')) { writes.push(r.url()); return route.abort(); }
          return route.continue();
        });
        await page.goto(origin + '/integrated-brand-brain/brand-brain', { waitUntil: 'networkidle' });
        await page.locator(`.bw-cell-number.${tenant === 'kondor' ? 'unanswered' : 'answered'}`).first().click();
        const dialog = page.getByRole('dialog');
        const details = dialog.locator('details').first();
        if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
        const input = dialog.getByRole('textbox');
        const original = await input.inputValue();
        const text = 'متن آزمایشی فایل برای بررسی پیش‌نویس';
        const extracted = page.waitForResponse(r => r.url().endsWith('/extract'));
        await dialog.getByLabel('افزودن پیوست').setInputFiles({ name: 'answer.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
        assert.equal((await extracted).status(), 200);
        await expect(input).toHaveValue([original.trimEnd(), text].filter(Boolean).join('\n\n'));
        await input.fill('متن ویرایش‌شده؛ ذخیره نمی‌شود');
        await dialog.screenshot({ path: `/tmp/upload-draft-${tenant}-${width}.png` });
        await dialog.getByRole('button', { name: 'پاک کردن پیش‌نویس' }).click();
        assert.equal(await input.inputValue(), '');
        if (tenant === 'nazari') assert.ok((await dialog.locator('[data-saved-answer]').textContent()).trim());
        assert.deepEqual(writes, []);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ tenant, width, extracted: true, editable: true, cleared: true, noAnswerWrites: true }));
        await context.close();
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
