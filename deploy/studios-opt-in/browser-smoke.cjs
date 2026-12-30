// Zarifmosavar hostname was verified to resolve to the SSH server; its existing certificate lacks this hostname.
// Read-only check: no studio settings or brand records are changed.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const slugs = ['graphic-designer', 'director', 'campaign-designer', 'brand-digital-activation', 'story-teller', 'brand-promoter', 'detail-design', 'secure-chat', 'bexlogix'];
(async () => {
  const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const tenant of ['zarifmosavar', 'kondor']) {
      for (const width of [1440, 390]) {
        const session = sessions.find(s => s.tenant === tenant);
        assert.ok(session);
        const origin = `https://${tenant}.bextudio.com`;
        const context = await browser.newContext({ ignoreHTTPSErrors: tenant === 'zarifmosavar', viewport: { width, height: 1000 } });
        await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }]);
        const page = await context.newPage();
        await page.goto(origin + '/home', { waitUntil: 'networkidle' });
        assert.equal(new URL(page.url()).pathname, '/home');
        for (const slug of slugs) assert.equal(await page.locator(`a[href="/agents/${slug}"]`).count(), 0, `${tenant}: ${slug} navigation`);
        if (width === 1440 && tenant === 'zarifmosavar') {
          for (const slug of slugs) {
            await page.goto(origin + '/agents/' + slug, { waitUntil: 'domcontentloaded' });
            await page.waitForURL('**/home');
            console.log(JSON.stringify({ tenant, directStudioBlocked: slug }));
          }
        }
        console.log(JSON.stringify({ tenant, width, allNineStudiosHidden: true }));
        await context.close();
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
