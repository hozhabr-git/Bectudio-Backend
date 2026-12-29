// Authorized production chat check. Record test run IDs for scoped SQL cleanup;
// preserve agent_run_usage by detaching run_id before deleting these runs.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { chromium } = require('../../Frontend/node_modules/playwright');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const api = process.env.SMOKE_API || `${base}/api/v1`;
const runFile = process.env.SMOKE_RUNS_FILE;
if (!runFile) throw Error('SMOKE_RUNS_FILE is required for test-run cleanup.');
const previous = process.env.SMOKE_RESUME === '1' ? JSON.parse(readFileSync(runFile, 'utf8')) : null;
const marker = previous?.marker || `CHAT-${randomUUID().slice(0, 8)}`;
const runIds = previous?.runIds || [];
writeFileSync(runFile, JSON.stringify({ marker, runIds }));
(async () => {
  const login = await fetch(`${api}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.SMOKE_EMAIL || 'nazari-co@gmail.com', password: process.env.NAZARI_SMOKE_PASSWORD }),
  });
  assert.ok(login.ok, `Login HTTP ${login.status}`);
  const { data: session } = await login.json();
  const browser = await chromium.launch({ headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await context.addCookies([
      { name: 'bextudio_access', value: session.accessToken, url: base },
      { name: 'bextudio_refresh', value: session.refreshToken, url: base },
      { name: 'bextudio_locale', value: 'fa', url: base },
    ]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/integrated-brand-brain/brand-brain#chat`);
    const panel = page.locator('#brain-panel-chat');
    await panel.getByRole('button', { name: 'New Chat', exact: true }).click();
    const label = panel.getByText('OpenRouter · anthropic/claude-sonnet-5.5', { exact: true });
    await label.waitFor();
    async function send(prompt) {
      await panel.getByRole('textbox', { name: 'پیام به مغز برند', exact: true }).fill(prompt);
      const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/brain/stream') && r.request().method() === 'POST', { timeout: 180000 });
      await panel.getByRole('button', { name: 'ارسال پیام', exact: true }).click();
      const response = await responsePromise;
      assert.ok(response.ok(), `Chat HTTP ${response.status()}`);
      assert.equal(response.url(), `${base}/api/brain/stream`);
      console.log(`Chat request: ${response.url()} (HTTP ${response.status()})`);
      const events = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
      const failure = events.find(e => e.type === 'error');
      assert.ok(!failure, failure?.message);
      const done = events.find(e => e.type === 'done');
      assert.ok(done?.runId, 'Chat response was not persisted');
      runIds.push(done.runId);
      writeFileSync(runFile, JSON.stringify({ marker, runIds }));
      assert.equal(done.provider, 'OpenRouter');
      assert.equal(done.model, 'anthropic/claude-sonnet-5.5');
      const answer = events.filter(e => e.type === 'delta').map(e => e.text).join('');
      assert.ok(answer.trim());
      return answer;
    }
    const prompt = `${marker}: طبق پاسخ ذخیره‌شده سؤال ۷۳، رنگ اصلی برند نظری چیست؟ کوتاه بگو.`;
    if (!previous) {
    const answer = await send(prompt);
    assert.match(answer, /بنفش|purple/i);
    const followup = await send('کد هگز همین رنگ را فقط در یک خط بگو.');
    assert.match(followup, /542e91/i);
    await page.reload();
    await label.waitFor();
    await panel.getByText(prompt, { exact: true }).waitFor();
    }
    await panel.getByRole('button', { name: 'New Chat', exact: true }).click();
    await panel.getByRole('button', { name: 'History', exact: true }).click();
    await panel.getByText(prompt.slice(0, 120), { exact: true }).click();
    await panel.getByText('کد هگز همین رنگ را فقط در یک خط بگو.', { exact: true }).waitFor();
    await panel.getByText(prompt, { exact: true }).waitFor();
    assert.match(await panel.innerText(), /542e91/i);
    assert.equal(await panel.getByText('Unable to process request', { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    if (process.env.SMOKE_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_SCREENSHOT });
    await page.setViewportSize({ width: 390, height: 844 });
    await label.scrollIntoViewIfNeeded();
    const box = await label.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 390, 'Provider label overflows mobile viewport');
    console.log(JSON.stringify({ provider: 'OpenRouter', model: 'anthropic/claude-sonnet-5.5', turns: runIds.length,
      checks: ['fresh chat reads saved brand color', 'follow-up reads conversation', 'reload restores chat', 'database history loads both turns', 'provider label fits mobile', 'no browser exceptions'], runIds }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message.slice(0, 1500)); process.exitCode = 1; });
