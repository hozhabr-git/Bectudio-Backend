// Read-only browser check of the brand's actual service settings; no AI calls.
const assert = require('node:assert/strict');
const { chromium } = require('../../Frontend/node_modules/playwright');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const api = process.env.SMOKE_API || `${base}/api/v1`;
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const services = [
  ['SERVICE_ARCHITECTURE', '/services/architecture'],
  ['SERVICE_ARCHITECTURE', '/services/architecture?view=characters'],
  ['SERVICE_SOCIAL_NETWORKS', '/services/social-networks'],
  ['SERVICE_METAVERSE', '/services/metaverse'],
];

(async () => {
  const login = await fetch(`${api}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nazari-co@gmail.com', password: process.env.NAZARI_SMOKE_PASSWORD }),
  });
  assert.equal(login.status, 200, `Login HTTP ${login.status}`);
  const { data: session } = await login.json();
  const response = await fetch(`${api}/brands/${brand}/studio-visibility`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
  assert.equal(response.status, 200);
  const { data: visibility } = await response.json();
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await context.addCookies([
      { name: 'bextudio_access', value: session.accessToken, url: base },
      { name: 'bextudio_refresh', value: session.refreshToken, url: base },
      { name: 'bextudio_locale', value: 'fa', url: base },
    ]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => {
      if (['document', 'xhr', 'fetch'].includes(r.request().resourceType()) && r.status() >= 400) errors.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
    });
    async function checkHome() {
      assert.equal(new URL(page.url()).pathname, '/home');
      await page.locator('.bw-hub-page').waitFor({ state: 'visible' });
      for (const [key, href] of services) {
        assert.equal(await page.locator(`.bw-hub-page a[href="${href}"]`).count(), visibility[key] === true ? 1 : 0, `Home visibility: ${href}`);
        if (visibility[key] !== true) assert.equal(await page.locator(`a[href="${href}"]`).count(), 0, `Navigation visibility: ${href}`);
      }
      const activeLinks = await page.locator('.bw-hub-page a[href^="/agents/"], .bw-hub-page a[href^="/studio/"]').evaluateAll(links => links.map(link => link.getAttribute('href')));
      assert.equal(activeLinks.includes('/agents/graphic-designer'), visibility.IMAGE_GENERATOR !== false, 'Graphic Designer visibility differs from brand settings');
      assert.equal(activeLinks.includes('/agents/director'), visibility.VIDEO_GENERATOR !== false, 'Director visibility differs from brand settings');
      assert.equal(new Set(activeLinks).size, activeLinks.length, 'Duplicate home skills');
      assert.equal(await page.getByText('This page hit a snag', { exact: true }).count(), 0);
      return activeLinks.length;
    }
    await page.goto(`${base}/home`, { waitUntil: 'networkidle', timeout: 90000 });
    const count = await checkHome();
    await page.reload({ waitUntil: 'networkidle' });
    await checkHome();
    if (process.env.HOME_SCREENSHOT_PREFIX) await page.screenshot({ path: `${process.env.HOME_SCREENSHOT_PREFIX}-desktop.png` });
    console.log(`Desktop and refresh passed: ${count} active agent/skill links; services match backend activation.`);
    for (const [key, href] of services) {
      if (visibility[key] === true) continue;
      await page.goto(`${base}${href}`, { waitUntil: 'networkidle', timeout: 90000 });
      await checkHome();
      console.log(`Inactive direct route redirects home: ${href}`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await checkHome();
    if (process.env.HOME_SCREENSHOT_PREFIX) await page.screenshot({ path: `${process.env.HOME_SCREENSHOT_PREFIX}-mobile.png`, fullPage: true });
    await page.locator('[data-slot="sidebar-trigger"]').click();
    for (const [key, href] of services) {
      if (visibility[key] !== true) assert.equal(await page.locator(`a[href="${href}"]`).count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log('Mobile home and sidebar passed; no browser exceptions or failed app requests.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message.slice(0, 2000)); process.exitCode = 1; });
