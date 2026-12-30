// Read-only live check of the default-hidden standalone brand link.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
(async () => {
  const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const tenant of ['nazari', 'kondor', 'vantori', 'zarifmosavar']) for (const width of [1440, 390]) {
      const session = sessions.find(s => s.tenant === tenant && !s.admin);
      assert.ok(session);
      const origin = `https://${tenant}.bextudio.com`;
      const context = await browser.newContext({ viewport: { width, height: 1000 } });
      await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }, { name: 'bextudio_locale', value: 'fa', url: origin }]);
      const page = await context.newPage();
      await page.goto(origin + '/home', { waitUntil: 'networkidle' });
      assert.equal(new URL(page.url()).pathname, '/home');
      if (width === 390) await page.locator('[data-sidebar="trigger"]').click();
      await expect(page.getByRole('button', { name: 'مغز یکپارچه برند', exact: true })).toBeVisible();
      await expect(page.locator('[data-slot="sidebar"]').last()).toBeVisible();
      assert.equal(await page.locator('[data-slot="sidebar"] a[href="/brand"]').count(), 0);
      console.log(JSON.stringify({ tenant, width, brandLinkHidden: true, brainNavigationVisible: true }));
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
