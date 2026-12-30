// Read-only production check: open questions without submitting any answers.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
(async () => {
  const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', headless: true });
  try {
    for (const tenant of ['kondor', 'nazari']) {
      const session = sessions.find(s => s.tenant === tenant && !s.admin);
      assert.ok(session, `Missing ${tenant} session`);
      for (const width of [1440, 390]) {
        const origin = `https://${tenant}.bextudio.com`;
        const context = await browser.newContext({ viewport: { width, height: 1000 } });
        await context.addCookies([{ name: 'bextudio_access', value: session.token, url: origin }]);
        const page = await context.newPage();
        const writes = [], errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('request', r => { if (/\/api\/(owner-notes|brain\/answers)/.test(r.url()) && ['POST', 'PATCH', 'DELETE'].includes(r.method())) writes.push(r.method()); });
        await page.goto(origin + '/integrated-brand-brain/brand-brain', { waitUntil: 'networkidle' });
        await page.locator(`.bw-cell-number.${tenant === 'kondor' ? 'unanswered' : 'answered'}`).first().click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        const details = dialog.locator('details').first();
        assert.equal(await details.evaluate(el => el.open), tenant === 'kondor');
        if (tenant === 'kondor') {
          assert.equal(await dialog.getByRole('textbox').isVisible(), true);
          assert.equal(await dialog.getByRole('textbox').inputValue(), '');
          assert.equal(await dialog.getByText('دستور تازه برای مغز برند', { exact: true }).count(), 0);
          assert.equal(await details.locator('h3').textContent(), await dialog.locator('[data-slot="dialog-title"]').textContent());
          assert.equal(await dialog.getByText('هنوز پاسخی ثبت نشده است.', { exact: true }).count(), 0);
          await dialog.getByRole('textbox').fill('پاسخ آزمایشی — ذخیره نمی‌شود');
          assert.equal(await dialog.getByRole('textbox').inputValue(), 'پاسخ آزمایشی — ذخیره نمی‌شود');
        }
        if (tenant === 'nazari') {
          await details.locator('summary').click();
          const input = dialog.getByRole('textbox');
          await input.waitFor();
          assert.ok((await input.inputValue()).trim().length > 0);
          assert.ok(!(await input.inputValue()).startsWith('در پاسخ سؤال'));
          assert.equal(await dialog.locator('[data-saved-answer]').count(), 1);
          assert.ok(await page.locator('.bw-chapter-cell.is-answered').count() > 0);
          await dialog.screenshot({ path: `/tmp/answer-edit-${width}.png` });
        }
        assert.deepEqual(writes, []);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ tenant, width, expectedEditorState: true, noWrites: true }));
        await context.close();
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
