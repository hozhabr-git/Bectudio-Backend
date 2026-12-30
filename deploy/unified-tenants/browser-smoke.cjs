const fs=require('fs');const assert=require('node:assert/strict');const {chromium,devices}=require('@playwright/test');
(async()=>{
const sessions=JSON.parse(fs.readFileSync(process.env.SMOKE_SESSIONS||'/tmp/unified-browser-sessions.json','utf8'));
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
try{for(const session of sessions){
 const origin=process.env.SMOKE_LIVE==='true'?`https://${session.tenant}.bextudio.com`:`http://${session.tenant}.localhost:3309`;
 const context=await browser.newContext({...devices['Pixel 5']});await context.addCookies([{name:'bextudio_access',value:session.token,url:origin}]);
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let r=await page.goto(origin+'/home',{waitUntil:'networkidle',timeout:60000});assert.equal(r.status(),200);assert.ok(page.url().endsWith('/home'));
 await page.locator('.bw-hub-page').waitFor();
 const heading=await page.locator('h1').first().innerText();assert.ok(heading.toLowerCase().includes(session.tenant));
 if(process.env.SMOKE_SCREENSHOTS)await page.screenshot({path:process.env.SMOKE_SCREENSHOTS+'/'+session.tenant+'.png',fullPage:true});
 r=await page.goto(origin+'/integrated-brand-brain/brand-brain',{waitUntil:'networkidle',timeout:60000});assert.equal(r.status(),200);assert.ok(page.url().includes('/brand-brain'));
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({tenant:session.tenant,mobileHome:true,brandBrain:true,javascriptErrors:errors.length}));await context.close();
}}finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exit(1)});
