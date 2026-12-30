const fs=require('node:fs'); const assert=require('node:assert/strict'); const {chromium}=require('@playwright/test');
(async()=>{
 const sessions=JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json','utf8'));
 sessions.push({...sessions.find(session=>session.tenant==='kondor'),tenant:'app',admin:false});
 const browser=await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true});
 try { for(const session of sessions) {
  const origin=`https://${session.tenant}.bextudio.com`;
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addCookies([{name:'bextudio_access',value:session.token,url:origin}]);
  const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const path=session.admin?'/admin/brand-brain-information/question-bank':'/integrated-brand-brain/roadmap/questionnaire';
  const response=await page.goto(origin+path,{waitUntil:'networkidle',timeout:60000});assert.equal(response.status(),200);assert.equal(new URL(page.url()).pathname,path);
  if(session.admin) {
    assert.equal(await page.locator('[data-brand-question]').count(),95);
    assert.equal(await page.locator('aside nav a').first().getAttribute('href'),'/admin');
    await page.locator('[data-brand-question] summary').first().click();
    assert.ok(await page.locator('[data-brand-question] textarea[name="question_text"]').first().isVisible());
    if(process.env.QUESTION_SCREENSHOT)await page.screenshot({path:process.env.QUESTION_SCREENSHOT});
  } else {
    const prefix=session.tenant==='nazari'?'nazari_brain_202612_':'shared_brand95_';
    const links=page.locator(`a[href*="/roadmap/questionnaire/${prefix}"]`);
    const hrefs=await links.evaluateAll(items=>items.map(item=>item.getAttribute('href')));
    assert.equal(new Set(hrefs).size,15);
    await page.goto(origin+hrefs[0],{waitUntil:'networkidle',timeout:60000});
    assert.ok(new URL(page.url()).pathname.includes(prefix));
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({tenant:session.tenant,admin:session.admin,page:true,javascriptErrors:errors.length}));await context.close();
 }}finally{await browser.close()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
