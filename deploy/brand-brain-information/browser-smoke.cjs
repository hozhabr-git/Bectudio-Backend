// Run locally with a private /tmp/brand-question-sessions.json. Never saves data.
const fs=require('node:fs');const assert=require('node:assert/strict');const{chromium}=require('@playwright/test');
(async()=>{
const sessions=JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json','utf8'));
const admin=sessions.find(s=>s.admin);const origin='https://app.bextudio.com';const root='/admin/brand-brain-information';
let nazariId;
const browser=await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true});
try{
 for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:1000}});await context.addCookies([{name:'bextudio_access',value:admin.token,url:origin},{name:'bextudio_admin_locale',value:'fa',url:origin}]);
  const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/\/api\/brain\/(answers|attachments)/.test(r.url())&&['POST','PATCH','DELETE'].includes(r.method()))writes.push(r.method())});
  await page.goto(origin+root,{waitUntil:'networkidle',timeout:60000});assert.equal(await page.locator('h1').innerText(),'اطلاعات مغز برند');
  const brands=await page.locator('[data-brain-brand]').evaluateAll(links=>links.map(a=>({href:a.getAttribute('href'),name:a.querySelector('h2').textContent.toLowerCase()})));
  assert.ok(brands.length>=13);nazariId=brands.find(b=>b.name==='nazari').href.split('/').pop();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  if(width===1440){await page.goto(origin+root+'?q=kondor',{waitUntil:'networkidle'});assert.equal(await page.locator('[data-brain-brand]').count(),1);assert.equal((await page.locator('[data-brain-brand] h2').innerText()).toLowerCase(),'kondor');}
  if(width===390){await page.locator('details.md\\:hidden > summary').click();assert.ok(await page.locator('details.md\\:hidden nav a').first().isVisible());await page.locator('details.md\\:hidden nav a').first().click();}
  for(const name of (width===1440?['nazari','kondor','vantori']:['nazari'])){
   const brand=brands.find(b=>b.name===name);assert.ok(brand);await page.goto(origin+brand.href,{waitUntil:'networkidle',timeout:60000});
   assert.equal(await page.locator('[data-brain-question]').count(),95);
   assert.equal(await page.locator('[data-brain-count]').getAttribute('data-brain-count'),'95');
   if(name==='nazari')assert.equal(await page.locator('[data-brain-answered]').getAttribute('data-brain-answered'),'95');
   await page.locator('[data-brain-question] summary').first().click();await page.getByRole('button',{name:'ویرایش پاسخ',exact:true}).first().click();
   await page.getByLabel('پاسخ برند',{exact:true}).waitFor({state:'visible'});await page.getByRole('button',{name:'انصراف',exact:true}).click();
   await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`/tmp/admin-brain-${name}-${width}.png`,fullPage:false});
   const attachmentResponse=page.waitForResponse(r=>r.url().includes('/api/brain/attachments/')&&r.request().method()==='GET');
   await page.getByRole('tab',{name:'پیوست‌ها و دارایی‌ها',exact:true}).click();assert.equal((await attachmentResponse).status(),200);
   await page.getByRole('tab',{name:/لوگو و آیکون/}).click();assert.ok(await page.getByRole('button',{name:'ذخیره در مغز برند',exact:true}).isVisible());
   await page.getByRole('tab',{name:/محصول/}).click();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  }
  await page.goto(origin+'/admin/brand-questions',{waitUntil:'networkidle',timeout:60000});assert.equal(new URL(page.url()).pathname,root+'/question-bank');assert.equal(await page.locator('[data-brand-question]').count(),95);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log(JSON.stringify({width,brandPages:true,questions:95,attachments:true,oldLink:true,noWrites:true,noOverflow:true}));await context.close();
 }
 const owner=sessions.find(s=>s.tenant==='kondor');const context=await browser.newContext();await context.addCookies([{name:'bextudio_access',value:owner.token,url:origin}]);const page=await context.newPage();await page.goto(origin+root,{waitUntil:'networkidle',timeout:60000});assert.equal(new URL(page.url()).pathname,'/home');assert.equal(await page.locator('[data-brain-brand]').count(),0);const denied=await context.request.get(origin+'/api/brain/attachments/'+nazariId);assert.equal(denied.status(),403);console.log(JSON.stringify({nonAdminDenied:true,crossBrandAttachmentsDenied:true}));await context.close();
}finally{await browser.close()}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
