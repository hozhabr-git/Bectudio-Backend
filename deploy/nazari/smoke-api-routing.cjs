// Read-only routing smoke check; no model calls or saved data.
const assert = require('node:assert/strict');
const { chromium } = require('../../Frontend/node_modules/playwright');
const base = process.env.SMOKE_PUBLIC_ORIGIN || 'https://nazari.bextudio.com';
const api = process.env.SMOKE_API || `${base}/api/v1`;
const brand = '861253a7-14f3-4c8b-b742-a851b3278ede';
(async () => {
  const login = await fetch(`${api}/auth/login`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})});
  assert.equal(login.status,200,`Login HTTP ${login.status}`);
  const {data:session} = await login.json();
  const cookie = `bextudio_access=${session.accessToken}; bextudio_refresh=${session.refreshToken}; bextudio_locale=fa`;
  async function get(url, backend = false) {
    const response = await fetch(url,{headers:backend?{Authorization:`Bearer ${session.accessToken}`}:{Cookie:cookie},signal:AbortSignal.timeout(45000)});
    assert.equal(response.status,200,`${new URL(url).pathname}: HTTP ${response.status}`);
    const body = await response.json();
    if(backend) assert.equal(body.success,true);
    console.log(`HTTP 200 ${new URL(url).pathname}`);
    return backend ? body.data : body;
  }
  await get(`${api}/auth/me`,true);
  for(const path of [`brands/${brand}/intake`, `brands/${brand}/owner-notes/edit-access`, `brands/${brand}/studio-visibility`, `brands/${brand}/agent-entitlements`, `brands/${brand}/my-agent-overrides`, 'catalog/agents']) await get(`${api}/${path}`,true);
  const backendNotes = await get(`${api}/brands/${brand}/owner-notes`,true);
  const notes = await get(`${base}/api/owner-notes/${brand}`);
  assert.deepEqual(notes,backendNotes,'Owner-note server route differs from backend');
  const backendAttachments = await get(`${api}/brands/${brand}/brain-attachments`,true);
  const attachments = await get(`${base}/api/brain/attachments/${brand}`);
  assert.deepEqual(attachments,backendAttachments,'Attachment server route differs from backend');
  await get(`${base}/api/voice/status`);
  await get(`${base}/api/usage/summary`);
  // Empty payloads reach each mutation handler but cannot change data or invoke AI.
  for(const [path,method,multipart] of [
    ['/api/brain/stream','POST',false],
    ['/api/brain/answers','PATCH',false],
    [`/api/brain/import/${brand}`,'POST',true],
    [`/api/brain/attachments/${brand}`,'POST',true],
    [`/api/owner-notes/${brand}`,'POST',true],
    ['/api/voice/transcribe','POST',true],
    ['/api/voice/speak','POST',false],
    ['/api/agent-history-upload','POST',true],
  ]) {
    const response = await fetch(`${base}${path}`,{
      method, headers:{Cookie:cookie,Origin:base,...(multipart?{}:{'Content-Type':'application/json'})},
      body:multipart?new FormData():'{}',signal:AbortSignal.timeout(45000),
    });
    assert.equal(response.status,400,`${method} ${path}: expected validation error, got HTTP ${response.status}`);
    assert.match(response.headers.get('content-type'),/application\/json/);
    console.log(`Handler reached: ${method} ${path} (invalid payload rejected)`);
  }
  const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {})});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:1100}});
    await context.addCookies([{name:'bextudio_access',value:session.accessToken,url:base},{name:'bextudio_refresh',value:session.refreshToken,url:base},{name:'bextudio_locale',value:'fa',url:base}]);
    const page = await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',response=>{
      if(['document','xhr','fetch'].includes(response.request().resourceType()) && response.status()>=400) errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`);
    });
    page.on('request',request=>{
      if(new URL(base).hostname.endsWith('bextudio.com') && /^(localhost|127\.0\.0\.1)$/.test(new URL(request.url()).hostname)) errors.push(`Production request sent to localhost: ${new URL(request.url()).pathname}`);
    });
    for(const path of ['/integrated-brand-brain/brand-brain#attachments','/brand-owner-note','/agents/graphic-designer']) {
      await page.goto(`${base}${path}`,{waitUntil:'networkidle',timeout:90000});
      assert.ok(!page.url().includes('/login'),'Unexpected login redirect');
      assert.equal(await page.getByText('This page hit a snag',{exact:true}).count(),0);
      if(process.env.EXPECT_CALENDAR_HIDDEN==='1') assert.equal(await page.locator('a[href="/services/content-calendar"]').count(),0,'Calendar is still in navigation');
      console.log(`Page loaded: ${path}`);
    }
    if(process.env.EXPECT_CALENDAR_HIDDEN==='1') {
      await page.setViewportSize({width:390,height:844});
      await page.locator('[data-slot="sidebar-trigger"]').click();
      assert.equal(await page.locator('a[href="/services/content-calendar"]').count(),0);
      console.log('Calendar hidden in desktop and mobile sidebar');
    }
    assert.deepEqual(errors,[]);
    console.log('Routing checks passed; owner notes and attachments match NestJS data; no browser exceptions or failed app requests.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error.message.slice(0,2000));process.exitCode=1;});
