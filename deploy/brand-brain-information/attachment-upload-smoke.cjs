// Checks local file selection only: no production attachment is saved.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
(async () => {
  const token = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8')).find(s => s.admin).token;
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 1050 } });
      await context.addInitScript(() => localStorage.setItem('bextudio-admin-theme', 'dark'));
      const origin = 'https://app.bextudio.com';
      await context.addCookies([{ name: 'bextudio_access', value: token, url: origin }, { name: 'bextudio_admin_locale', value: 'fa', url: origin }]);
      const page = await context.newPage();
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', r => { if (r.url().includes('/api/brain/attachments/') && ['POST', 'PATCH', 'DELETE'].includes(r.method())) writes.push(r.method()); });
      await page.goto(origin + '/admin/brand-brain-information?q=nazari', { waitUntil: 'networkidle' });
      await page.locator('[data-brain-brand]').click();
      await page.getByRole('tab', { name: 'پیوست‌ها و دارایی‌ها', exact: true }).click();
      const input = page.getByLabel('فایل مرجع', { exact: true });
      await input.setInputFiles({ name: 'preview.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6L9sAAAAASUVORK5CYII=', 'base64') });
      const preview = page.getByAltText('پیش‌نمایش فایل انتخاب‌شده');
      await preview.waitFor();
      await page.waitForFunction(() => { const img = document.querySelector('img[alt="پیش‌نمایش فایل انتخاب‌شده"]'); return img?.complete && img.naturalWidth > 0; });
      const upload = page.getByRole('button', { name: 'تغییر فایل', exact: true });
      const tile = await page.locator('[aria-live="polite"]').boundingBox();
      const button = await upload.boundingBox();
      assert.equal(button.width, 96);
      assert.equal(button.height, 96);
      assert.equal(tile.width, button.width);
      assert.equal(tile.height, button.height);
      assert.ok((await upload.boundingBox()).y < (await page.getByLabel('توضیح صاحب برند، کاربرد و ابعاد').boundingBox()).y);
      for (const dark of [true, false]) {
        if (!dark) await page.getByRole('button', { name: 'Switch admin panel to light mode' }).click();
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
        await upload.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `/tmp/attachment-upload-${width}-${dark ? 'dark' : 'light'}.png` });
      }
      await page.getByRole('button', { name: 'حذف فایل انتخاب‌شده' }).click();
      assert.equal(await preview.count(), 0);
      await input.setInputFiles({ name: 'reference.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
      await page.getByText('reference.pdf', { exact: true }).waitFor();
      assert.deepEqual(errors, []);
      assert.deepEqual(writes, []);
      console.log(JSON.stringify({ width, preview: true, uploadAboveDescription: true, darkAndLight: true, noOverflow: true, noWrites: true }));
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
