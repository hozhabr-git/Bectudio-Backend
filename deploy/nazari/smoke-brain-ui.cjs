const assert = require('node:assert/strict');
const { writeFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { chromium } = require('../../Frontend/node_modules/playwright');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const title = `مرجع آزمون مرورگر ${Date.now()}`;
const marker = `UI-${randomUUID().slice(0,8).toUpperCase()}`;
(async () => {
  const login = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nazari-co@gmail.com', password: process.env.NAZARI_SMOKE_PASSWORD }) }).then(r => r.json());
  assert.ok(login.data?.accessToken);
  const headers = { Cookie: `bextudio_access=${login.data.accessToken}`, Origin: base };
  const endpoint = `${base}/api/brain/attachments/${brand}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await context.addCookies([{ name: 'bextudio_access', value: login.data.accessToken, url: base }, { name: 'bextudio_refresh', value: login.data.refreshToken, url: base }, { name: 'bextudio_locale', value: 'fa', url: base }]);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) console.log('HTTP', response.status(), new URL(response.url()).pathname); });
  try {
    await page.goto(`${base}/integrated-brand-brain/brand-brain#attachments`);
    await page.getByLabel('عنوان پیوست', { exact: true }).fill(title);
    await page.getByLabel('فایل مرجع', { exact: true }).setInputFiles({ name: 'browser-reference.txt', mimeType: 'text/plain', buffer: Buffer.from(`شناسه نمونه آزمایشی: ${marker}`) });
    await page.getByRole('button', { name: 'ذخیره در مغز برند', exact: true }).click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor({ timeout: 30000 });
    await page.reload();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    const card = page.locator('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await card.getByRole('button', { name: 'ویرایش', exact: true }).click();
    await page.getByLabel('توضیح صاحب برند، کاربرد و ابعاد', { exact: true }).fill('فقط برای بررسی اتصال؛ ابعاد آزمایشی ۴ در ۶ سانتی‌متر.');
    await page.getByRole('button', { name: 'ذخیره در مغز برند', exact: true }).click();
    await card.getByText('فقط برای بررسی اتصال؛ ابعاد آزمایشی ۴ در ۶ سانتی‌متر.', { exact: true }).waitFor();
    console.log('Browser upload, persistence, RTL reference card and metadata editing passed');
    await page.goto(`${base}/agents/secure-chat`);
    await page.getByRole('textbox').fill(`در مرجع «${title}» شناسه نمونه آزمایشی چیست؟ سپس رنگ اصلی برند را بر اساس سؤال ۷۳ بگو. فقط همین دو مورد را به صورت فهرست بنویس.`);
    await page.getByRole('button', { name: 'ارسال', exact: true }).click();
    await page.waitForFunction(value => { const main=document.querySelector('main');return main?.innerText.includes(value) && /#542E91|KSU Purple|بنفش/i.test(main.innerText); }, marker, { timeout: 150000 });
    const output = await page.locator('main').first().innerText();
    assert.match(output, /#542E91|KSU Purple|بنفش/i);
    assert.ok(!output.includes('disabled for your user'));
    console.log('Default-enabled studio used both its new Brain attachment and the saved questionnaire');
    await page.goto(`${base}/integrated-brand-brain/brand-brain#attachments`);
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await card.getByRole('button', { name: 'حذف', exact: true }).click();
    await card.getByRole('button', { name: 'تأیید حذف', exact: true }).click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'خانه‌های دانش', exact: true }).click();
    await page.getByRole('button', { name: /^خانه ۹۵:/ }).click();
    const dialog = page.getByRole('dialog');
    assert.equal(await dialog.getByText('ویرایش پاسخ با متن، صدا یا فایل', { exact: true }).count(), 0);
    await dialog.getByText('تغییر پاسخ با دستور — گفتگو، صدا یا فایل', { exact: true }).click();
    const controls = dialog.getByRole('group', { name: 'ارسال دستور و ضبط صدا', exact: true });
    await controls.getByRole('button', { name: 'ارسال و اجرای دستور', exact: true }).waitFor();
    assert.equal(await controls.evaluate(element => getComputedStyle(element).justifyContent), 'center');
    assert.equal(await page.getByRole('dialog').getAttribute('dir'), 'rtl');
    assert.deepEqual(errors, []);
    console.log('Browser deletion, RTL answer dialog and centered command controls passed; no browser exceptions');
  } catch (error) {
    console.error('Browser check:', error.message.slice(0, 1000));
    console.error('Page:', page.url(), (await page.locator('main').first().innerText().catch(() => '')).slice(-1000));
    throw error;
  } finally {
    try {
    const items = await fetch(endpoint, { headers }).then(async r => { const data = await r.json(); if (!Array.isArray(data)) throw new Error(`Reference cleanup returned HTTP ${r.status}: ${data.message}`); return data; });
    for (const item of items.filter(item => item.title === title)) await fetch(`${endpoint}/${item.id}?revision=${item.revision}`, { method: 'DELETE', headers });
    if (process.env.SMOKE_PROMPT_FILE) await writeFile(process.env.SMOKE_PROMPT_FILE, JSON.stringify({ title, marker }), { mode: 0o600 });
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error.message.slice(0, 1000)); process.exitCode = 1; });
