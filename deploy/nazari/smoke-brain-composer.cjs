const assert=require('node:assert/strict');
const {chromium}=require('../../Frontend/node_modules/playwright');
const base=process.env.SMOKE_PUBLIC_ORIGIN||'https://nazari.bextudio.com';
const api=process.env.SMOKE_API||`${base}/api/v1`;
(async()=>{
const login=await fetch(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})});
assert.equal(login.status,200);
const {data:session}=await login.json();
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1100},permissions:['microphone']});
 await context.addCookies([{name:'bextudio_access',value:session.accessToken,url:base},{name:'bextudio_refresh',value:session.refreshToken,url:base},{name:'bextudio_locale',value:'fa',url:base}]);
 await context.addInitScript(()=>{ window.SpeechRecognition=undefined; window.webkitSpeechRecognition=undefined; });
 const page=await context.newPage();
 const sent=[],errors=[];let transcriptions=0;
 page.on('pageerror',e=>errors.push(e.message));
 // Only the LLM reply and speech recognition are stubbed; real UI, file import,
 // authentication and microphone recorder run normally with synthetic audio.
 await page.route('**/api/brain/stream',async route=>{
  sent.push(route.request().postDataJSON());
  await route.fulfill({status:200,contentType:'application/x-ndjson',body:JSON.stringify({type:'delta',text:'پاسخ آزمایشی'})+'\n'+JSON.stringify({type:'done',runId:'ui-test',sources:[]})+'\n'});
 });
 await page.route('**/api/voice/status',route=>route.fulfill({json:{sttProvider:'openrouter',sttReady:true,ttsProvider:'browser',ttsReady:true}}));
 await page.route('**/api/voice/transcribe',route=>{transcriptions++;return route.fulfill({json:{text:'پیام صوتی برند'}});});
 await page.goto(`${base}/integrated-brand-brain/brand-brain#chat`,{waitUntil:'networkidle',timeout:90000});
 const panel=page.locator('#brain-panel-chat');
 const input=panel.getByRole('textbox',{name:'پیام به مغز برند',exact:true});
 const newChat=panel.getByRole('button',{name:'New Chat',exact:true});
 const send=panel.getByRole('button',{name:'ارسال پیام',exact:true});
 await newChat.click();
 let box=await send.boundingBox(); assert.ok(box.width>=48&&box.height>=48,'Send target is smaller than 48px');
 await input.fill('پیام تایپی');
 await input.press('Shift+Enter');
 assert.match(await input.inputValue(),/\n/); assert.equal(sent.length,0);
 await input.press('Enter');
 await panel.getByText('پاسخ آزمایشی',{exact:true}).waitFor();
 assert.equal(sent.length,1); assert.equal(sent[0].prompt,'پیام تایپی');
 await newChat.click();
 await panel.getByRole('button',{name:'ضبط پیام صوتی',exact:true}).click();
 const stop=panel.locator('button[aria-pressed="true"]');
 await stop.waitFor();
 await page.waitForTimeout(600);
 await stop.click();
 await page.waitForFunction(()=>document.activeElement?.id==='brand-brain-prompt'&&document.activeElement.value==='پیام صوتی برند');
 assert.ok(transcriptions>0);
 await page.keyboard.press('Enter');
 await panel.getByText('پاسخ آزمایشی',{exact:true}).waitFor();
 assert.equal(sent.length,2);assert.equal(sent[1].prompt,'پیام صوتی برند');
 await newChat.click();
 const chooserPromise=page.waitForEvent('filechooser');
 await panel.getByRole('button',{name:'پیوست فایل',exact:true}).click();
 await (await chooserPromise).setFiles({name:'composer-check.txt',mimeType:'text/plain',buffer:Buffer.from('یادداشت آزمایشی برای بررسی دکمه ارسال')});
 await panel.getByText('composer-check.txt',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.activeElement?.id==='brand-brain-prompt');
 await page.keyboard.press('Enter');
 await panel.getByText('پاسخ آزمایشی',{exact:true}).waitFor();
 assert.equal(sent.length,3); assert.equal(sent[2].attachment.name,'composer-check.txt');
 await page.setViewportSize({width:390,height:844});
 await send.scrollIntoViewIfNeeded();box=await send.boundingBox();
 assert.ok(box.width>=48&&box.height>=48&&box.x>=0&&box.x+box.width<=390,'Send control overflows mobile layout');
 assert.deepEqual(errors,[]);
 if(process.env.COMPOSER_SCREENSHOT)await page.screenshot({path:process.env.COMPOSER_SCREENSHOT});
 console.log(JSON.stringify({checks:['48px send control desktop/mobile','Shift+Enter inserts newline','Enter sends typed text','recorder finish focuses transcript and Enter sends','file import focuses composer and Enter sends attachment','no browser exceptions'],stubbed:['LLM response','speech transcription']}));
}finally{await browser.close();}
})().catch(error=>{console.error(error.message.slice(0,2000));process.exitCode=1;});
