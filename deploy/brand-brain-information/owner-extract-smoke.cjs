// Read-only live verification: extract a harmless text file into the note draft.
// Blocks all mutations except the non-persisting extraction endpoint.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
(async () => {
 const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json','utf8'));
 const browser = await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true});
 try {
  for(const tenant of ['nazari','kondor','vantori']) for(const width of [390,1440]) {
   const session = sessions.find(s=>s.tenant===tenant && !s.admin);
   assert.ok(session);
   const origin = `https://${tenant}.bextudio.com`;
   const context = await browser.newContext({viewport:{width,height:1000}});
   try {
    await context.addCookies([{name:'bextudio_access',value:session.token,url:origin},{name:'bextudio_locale',value:'fa',url:origin}]);
    const page = await context.newPage();
    const writes = [], errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/**',async route=>{
     const r=route.request();
     if(['POST','PATCH','DELETE'].includes(r.method())&&!r.url().endsWith('/extract')) {writes.push(r.url());return route.abort();}
     return route.continue();
    });
    await page.goto(origin+'/integrated-brand-brain/brand-brain',{waitUntil:'domcontentloaded',timeout:60000});
    await expect(page.getByRole('heading',{name:'مؤلفه‌های دانش برند',exact:true})).toBeVisible();
    const counts=await page.locator('.bw-chapter header > span').allTextContents();
    assert.ok(counts.length && counts.every(t=>t.includes('مؤلفه')&&!t.includes('خانه')));
    const panel=page.locator('#brain-panel-notes');
    await expect(async () => {
     await page.getByRole('button',{name:'ملاحظات صاحب برند',exact:true}).click();
     await expect(panel).toBeVisible({timeout:1500});
    }).toPass({timeout:15000});
    const input=panel.getByRole('textbox');
    await input.fill('نوشتهٔ آزمایشی؛ ذخیره نمی‌شود');
    const text='متن آزمایشی استخراج فایل برای ملاحظات صاحب برند';
    const response=page.waitForResponse(r=>r.url().endsWith('/extract'));
    await panel.getByLabel('افزودن پیوست').setInputFiles({name:'owner-note.txt',mimeType:'text/plain',buffer:Buffer.from(text)});
    assert.equal((await response).status(),200);
    await expect(input).toHaveValue('نوشتهٔ آزمایشی؛ ذخیره نمی‌شود\n\n'+text);
    await input.fill('متن قابل ویرایش است؛ ذخیره نمی‌شود');
    await expect(input).toHaveValue('متن قابل ویرایش است؛ ذخیره نمی‌شود');
    if(tenant==='nazari') await page.screenshot({path:`/tmp/owner-extract-${width}.png`,fullPage:true});
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({tenant,width,componentLabels:true,extracted:true,editable:true,noDataWrites:true}));
   } finally {await context.close();}
  }
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
