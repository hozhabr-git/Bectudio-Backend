// Run with NODE_PATH=Frontend/node_modules node deploy/shared-pwa/smoke.cjs.
// Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH when using an existing browser binary.
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium, devices } = require('@playwright/test');

const hosts = process.argv.slice(2);
if (!hosts.length) hosts.push('app.bextudio.com', 'kondor.bextudio.com', 'ariachic.bextudio.com', 'autoplaza.bextudio.com', 'nazari.bextudio.com');

(async () => {
  const profile = mkdtempSync(join(tmpdir(), 'bextudio-pwa-smoke-'));
  // Incognito contexts intentionally cannot install PWAs.
  const context = await chromium.launchPersistentContext(profile, {
    ...devices['Pixel 5'],
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
  });
  try {
    for (const host of hosts) {
      const origin = `https://${host}`;
      const page = await context.newPage();
      try {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
          window.__pwaPromptSeen = false;
          window.__pwaPromptCalls = 0;
          window.addEventListener('beforeinstallprompt', event => {
            window.__pwaPromptSeen = true;
            const prompt = event.prompt.bind(event);
            event.prompt = (...args) => {
              window.__pwaPromptCalls++;
              return prompt(...args);
            };
          });
        });
        const response = await page.goto(`${origin}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        assert.equal(response.status(), 200);
        assert.equal(new URL(page.url()).origin, origin);
        const button = page.locator('[data-pwa-install-banner] button').first();
        await button.waitFor({ state: 'visible' });
        assert.ok(await button.isEnabled(), 'Install button must be enabled');
        assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), '/manifest.webmanifest');
        const manifestResponse = await context.request.get(`${origin}/manifest.webmanifest`);
        assert.equal(manifestResponse.status(), 200);
        const manifest = await manifestResponse.json();
        assert.equal(manifest.display, 'standalone');
        assert.equal(new URL(manifest.start_url, origin).origin, origin);
        assert.equal(new URL(manifest.scope, origin).origin, origin);
        for (const size of [180, 192, 512]) {
          const icon = await context.request.get(`${origin}/pwa-icon/${size}`);
          assert.equal(icon.status(), 200);
          assert.match(icon.headers()['content-type'], /image\/png/);
          const png = await icon.body();
          assert.equal(png.readUInt32BE(16), size);
          assert.equal(png.readUInt32BE(20), size);
        }
        await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
        const worker = await page.evaluate(async () => {
          const registration = await navigator.serviceWorker.ready;
          return { scope: registration.scope, script: registration.active.scriptURL };
        });
        assert.equal(worker.scope, `${origin}/`);
        assert.equal(worker.script, `${origin}/sw.js`);
        const cdp = await context.newCDPSession(page);
        await cdp.send('Page.enable');
        const installability = await cdp.send('Page.getInstallabilityErrors');
        assert.deepEqual(installability.installabilityErrors, [], 'Browser PWA eligibility');
        assert.deepEqual(errors, [], 'Browser JavaScript errors');
        await page.waitForFunction(() => window.__pwaPromptSeen, null, { timeout: 30000 });
        assert.ok(await page.evaluate(() => !!window.__bextudioInstall?.prompt), 'Early shared install event must be retained');
        await button.click();
        await page.waitForFunction(() => window.__pwaPromptCalls === 1);
        assert.equal(await page.locator('[data-pwa-install-banner] [role="status"]').count(), 0, 'Install click must call native prompt, not manual instructions');
        if (process.env.PWA_SCREENSHOT && host === hosts[0]) {
          await page.screenshot({ path: process.env.PWA_SCREENSHOT, fullPage: true });
        }
        console.log(JSON.stringify({ host, button: await button.innerText(), worker, installability, nativePromptSeen: await page.evaluate(() => window.__pwaPromptSeen), nativePromptCalls: await page.evaluate(() => window.__pwaPromptCalls) }));
      } finally {
        await page.close();
      }
    }
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
