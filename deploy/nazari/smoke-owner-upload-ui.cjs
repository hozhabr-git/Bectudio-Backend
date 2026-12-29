// Temporary file-only owner command; its answer contribution is undone in finally.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require('../../Frontend/node_modules/playwright');

const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
const fileName = `owner-upload-${randomUUID()}.txt`;
const marker = `UPLOAD-${randomUUID().slice(0, 8).toUpperCase()}`;

async function json(url, init) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(180000) });
  const result = await response.json();
  assert.ok(response.ok, `HTTP ${response.status}: ${result.message || 'Request failed'}`);
  return result;
}

(async () => {
  const { data: session } = await json(`${base}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nazari-co@gmail.com', password: process.env.NAZARI_SMOKE_PASSWORD }),
  });
  const headers = { Cookie: `bextudio_access=${session.accessToken}`, Origin: base };
  const endpoint = `${base}/api/owner-notes/${brand}`;
  const intake = async () => (await json(`${base}/api/v1/brands/${brand}/intake/page`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  })).data;
  const before = await intake();
  const target = before.sections.flatMap(section => section.questions).find(question => question.orderIndex === 95);
  assert.ok(target);
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await context.addCookies([
    { name: 'bextudio_access', value: session.accessToken, url: base },
    { name: 'bextudio_refresh', value: session.refreshToken, url: base },
    { name: 'bextudio_locale', value: 'fa', url: base },
  ]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(`${base}/integrated-brand-brain/brand-brain#attachments`);
    await page.getByLabel('عنوان پیوست', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('سؤال مرتبط', { exact: true }).count(), 0);
    assert.equal(await page.getByRole('link', { name: /سؤال مرتبط/ }).count(), 0);
    await page.getByRole('button', { name: 'خانه‌های دانش', exact: true }).click();
    await page.getByRole('button', { name: /^خانه ۹۵:/ }).click();
    const dialog = page.getByRole('dialog');
    assert.equal(await dialog.getByText('ویرایش پاسخ با متن، صدا یا فایل', { exact: true }).count(), 0);
    await dialog.getByText('تغییر پاسخ با دستور — گفتگو، صدا یا فایل', { exact: true }).click();
    const controls = dialog.getByRole('group', { name: 'ارسال دستور و ضبط صدا', exact: true });
    const send = controls.getByRole('button', { name: 'ارسال و اجرای دستور', exact: true });
    await send.scrollIntoViewIfNeeded();
    const sendBox = await send.boundingBox(), voiceBox = await controls.getByRole('button').first().boundingBox();
    assert.ok(sendBox && voiceBox);
    assert.ok(Math.abs((sendBox.y + sendBox.height / 2) - (voiceBox.y + voiceBox.height / 2)) < 6);
    assert.equal(await controls.evaluate(element => getComputedStyle(element).justifyContent), 'center');
    assert.equal(await dialog.getAttribute('dir'), 'rtl');
    if (process.env.SMOKE_QUESTION_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_QUESTION_SCREENSHOT });
    await page.setViewportSize({ width: 390, height: 844 });
    await send.scrollIntoViewIfNeeded();
    const mobileSend = await send.boundingBox(), mobileVoice = await controls.getByRole('button').first().boundingBox();
    if (process.env.SMOKE_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.SMOKE_MOBILE_SCREENSHOT });
    assert.ok(mobileSend && mobileVoice);
    assert.ok(Math.abs((mobileSend.y + mobileSend.height / 2) - (mobileVoice.y + mobileVoice.height / 2)) < 6, `Mobile command alignment: ${JSON.stringify({ send: mobileSend, voice: mobileVoice })}`);
    assert.ok(mobileSend.x >= 0 && mobileSend.x + mobileSend.width <= 390);
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.keyboard.press('Escape');
    console.log('Question dialog uses only commands; send and microphone are centered on the same row.');
    await page.getByRole('button', { name: 'ملاحظات صاحب برند', exact: true }).click();
    await page.getByRole('button', { name: 'آپلود فایل و افزودن اطلاعات', exact: true }).waitFor();
    console.log('Brain attachments have no related-question selector; integrated owner notes show upload control.');

    await page.goto(`${base}/brand-owner-note`);
    const upload = page.getByRole('button', { name: 'آپلود فایل و افزودن اطلاعات', exact: true });
    const chooserPromise = page.waitForEvent('filechooser');
    await upload.click();
    const chooser = await chooserPromise;
    await chooser.setFiles({ name: fileName, mimeType: 'text/plain', buffer: Buffer.from(
      `این یک بررسی موقت توسط صاحب برند است. فقط به پاسخ سؤال ۹۵ این جمله را اضافه کن و هیچ پاسخ یا اطلاعات دیگری را تغییر نده: شناسه یادداشت آزمایشی صاحب برند ${marker} است.`,
    ) });
    assert.equal(await page.getByRole('textbox', { name: 'ملاحظات صاحب برند', exact: true }).inputValue(), '');
    await page.getByRole('list', { name: 'فایل‌های آماده ارسال', exact: true }).getByText(fileName, { exact: true }).waitFor();
    const sent = page.waitForResponse(response => response.url() === endpoint && response.request().method() === 'POST', { timeout: 180000 });
    await page.getByRole('button', { name: 'ارسال فایل و افزودن اطلاعات', exact: true }).click();
    const response = await sent;
    assert.ok(response.ok(), `Upload HTTP ${response.status()}`);
    const note = await response.json();
    assert.equal(note.status, 'APPLIED', note.error || note.reply);
    assert.equal(note.source, 'attachment');
    assert.equal(note.text, '');
    assert.ok(note.sourceText.includes(marker));
    assert.deepEqual(note.matches.map(match => match.questionId), [target.id]);
    const after = await intake();
    assert.ok(after.answers[target.id].includes(marker));
    for (const [id, answer] of Object.entries(before.answers)) if (id !== target.id) assert.deepEqual(after.answers[id], answer);
    console.log('File-only command extracted, matched question 95 and updated only its answer.');

    await page.reload();
    const history = page.getByRole('region', { name: 'تاریخچه ملاحظات', exact: true });
    const link = history.getByRole('link', { name: fileName, exact: true });
    await link.waitFor();
    const card = history.locator('article').filter({ has: page.getByRole('link', { name: fileName, exact: true }) });
    const download = await fetch(new URL(await link.getAttribute('href'), base), { headers });
    assert.ok(download.ok);
    assert.ok((await download.text()).includes(marker));
    await card.getByRole('button', { name: 'ویرایش', exact: true }).click();
    await page.getByRole('list', { name: 'فایل‌های آماده ارسال', exact: true }).getByText(fileName, { exact: true }).waitFor();
    await page.getByRole('button', { name: 'انصراف از ویرایش', exact: true }).click();
    console.log('File, processing result and editing controls persist in history after refresh.');

    await card.getByRole('button', { name: 'حذف', exact: true }).click();
    await card.getByRole('button', { name: 'تأیید حذف ملاحظه و افزوده‌های آن', exact: true }).click();
    await link.waitFor({ state: 'detached' });
    assert.deepEqual((await intake()).answers, before.answers);
    assert.deepEqual(errors, []);
    if (process.env.SMOKE_SCREENSHOT) {
      await page.goto(`${base}/integrated-brand-brain/brand-brain#notes`);
      await page.getByRole('button', { name: 'آپلود فایل و افزودن اطلاعات', exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: process.env.SMOKE_SCREENSHOT });
    }
    console.log('UI deletion removed the test contribution; all original answers restored, no browser exceptions.');
  } finally {
    try {
      const history = await json(endpoint, { headers });
      for (const note of history.items.filter(note => note.attachments.some(file => file.name === fileName))) {
        await json(`${endpoint}/${note.id}?revision=${note.revision}`, { method: 'DELETE', headers });
      }
      assert.deepEqual((await intake()).answers, before.answers, 'Original answers were not restored');
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error.message.slice(0, 1000)); process.exitCode = 1; });
