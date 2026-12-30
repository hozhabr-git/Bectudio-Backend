const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
(async () => {
 const sessions = JSON.parse(fs.readFileSync('/tmp/brand-question-sessions.json','utf8'));
 const browser = await chromium.launch({executablePath:'/opt/google/chrome/chrome',headless:true});
 try {
  for (const session of sessions) {
   const origin = `https://${session.tenant}.bextudio.com`;
   const context = await browser.newContext({viewport:{width:390,height:900}});
   try {
    await context.addCookies([{name:'bextudio_access',value:session.token,url:origin},{name:'bextudio_locale',value:'fa',url:origin}]);
    const page = await context.newPage();
    await page.goto(origin+'/home',{waitUntil:'domcontentloaded',timeout:60000});
    assert.ok(!new URL(page.url()).pathname.includes('/login'));
    for (const width of [390,767,768,1440]) {
     await page.setViewportSize({width,height:900});
     const button = page.getByRole('button',{name:'دانلود اپلیکیشن bextudio',exact:true});
     if(width<768) await expect(button).toBeVisible();
     else await expect(button).toHaveCount(0);
     console.log(JSON.stringify({tenant:session.tenant,width,visible:width<768,passed:true}));
    }
    await page.setViewportSize({width:390,height:900});
    await context.clearCookies();
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded',timeout:60000});
    for (const width of [390,1440]) {
     await page.setViewportSize({width,height:900});
     const button = page.getByRole('button',{name:'دانلود اپلیکیشن bextudio',exact:true});
     if(width<768) await expect(button).toBeVisible();
     else await expect(button).toHaveCount(0);
     console.log(JSON.stringify({tenant:session.tenant,page:'login',width,visible:width<768,passed:true}));
    }
   } finally {await context.close();}
  }
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
