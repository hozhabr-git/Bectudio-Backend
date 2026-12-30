// Read-only live RTL layout verification for an empty brand.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
(async () => {
  const session = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8')).find(s => s.tenant === 'kondor');
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      const origin = 'https://kondor.bextudio.com';
      const context = await browser.newContext({ viewport: { width, height: 1100 } });
      await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }, { name: 'bextudio_locale', value: 'fa', url: origin }]);
      const page = await context.newPage();
      await page.goto(origin + '/integrated-brand-brain/brand-brain', { waitUntil: 'networkidle' });
      await page.locator('#brain-tab-chat').click();
      const card = page.locator('[data-brain-locked]');
      await card.waitFor();
      assert.equal(await card.getAttribute('dir'), 'rtl');
      assert.equal(await card.locator('dd').count(), 3);
      assert.equal(await card.locator('dd').last().textContent(), '۰');
      assert.equal((await card.locator('bdi').textContent()).toLowerCase(), 'kondor');
      assert.equal(await card.evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
      assert.equal(await card.evaluate(el => getComputedStyle(el).direction), 'rtl');
      const rects = await card.locator('dl > div').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
      if (width > 1000) assert.ok(rects[0].x > rects[1].x && rects[1].x > rects[2].x);
      else assert.ok(rects[0].y < rects[1].y && rects[1].y < rects[2].y);
      await card.screenshot({ path: `/tmp/brain-locked-${width}.png` });
      console.log(JSON.stringify({ width, rtl: true, responsive: true, localizedCount: true }));
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
