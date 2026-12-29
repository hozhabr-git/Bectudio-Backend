// Runs inside the new web container; passwords and access tokens never logged.
const assert = require('node:assert/strict');
const brand='861253a7-14f3-4c8b-b742-a851b3278ede';
async function main(){
 const base=process.env.SMOKE_PUBLIC_ORIGIN || 'http://nazari-web:3000';
 const api=process.env.SMOKE_PUBLIC_ORIGIN?`${base}/api/v1`:'http://nazari-backend:4000/api/v1';
 const r=await fetch(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'nazari-co@gmail.com',password:process.env.NAZARI_SMOKE_PASSWORD})});
 const auth=await r.json();assert.equal(r.status,200,JSON.stringify(auth));assert.ok(auth.data?.accessToken);
 const token=auth.data.accessToken;
 const headers={Authorization:`Bearer ${token}`,'X-Brand-Id':brand};
 for(const p of ['me/brands?page=1&limit=50',`brands/${brand}/intake/page`,`brands/${brand}/brain/status`]){
  const res=await fetch(`${api}/${p}`,{headers});const body=await res.json();assert.equal(res.status,200,JSON.stringify(body));
  if(p.endsWith('intake/page')){
   const page=body.data; assert.equal(page.session.brandId,brand);
   assert.equal(Object.values(page.answers).filter(v=>String(v||'').trim()).length,95);
   console.log('Questionnaire: 95 saved answers verified');
  }
  if(p.endsWith('brain/status'))console.log('Brain readiness:',JSON.stringify(body.data));
 }
 const cookie=`bextudio_access=${token}; bextudio_locale=fa`;
 const webHeaders={Cookie:cookie,Host:'nazari.bextudio.com','X-Forwarded-Host':'nazari.bextudio.com','X-Forwarded-Proto':'https'};
 const reauth=await fetch(base+'/login?reason=tenant-access',{headers:webHeaders,redirect:'manual'});
 assert.equal(reauth.status,200,'Tenant reauthentication must not redirect back into the app');
 const protectedService=await fetch(base+'/services/social-networks',{redirect:'manual'});
 assert.equal(protectedService.status,307);
 assert.ok(protectedService.headers.get('location')?.includes('/login?next='));
 console.log('Tenant reauthentication and anonymous service protection verified');
 let refreshToken=auth.data.refreshToken;
 for(const staleAccess of ['', 'expired']){
  const renewal=await fetch(base+'/brand-owner-note',{headers:{...webHeaders,Cookie:`${staleAccess?`bextudio_access=${staleAccess}; `:''}bextudio_refresh=${refreshToken}; bextudio_locale=fa`},redirect:'manual'});
  assert.equal(renewal.status,200,'A valid renewal token must retain access after the access cookie expires');
  const renewedCookies=renewal.headers.getSetCookie();
  assert.ok(renewedCookies.some(value=>value.startsWith('bextudio_access=')),'Renewed access cookie missing');
  refreshToken=renewedCookies.find(value=>value.startsWith('bextudio_refresh='))?.split(';')[0].slice('bextudio_refresh='.length);
  assert.ok(refreshToken,'Rotated renewal cookie missing');
  assert.ok(!(await renewal.text()).includes('NEXT_HTTP_ERROR_FALLBACK;500'));
 }
 console.log('Missing and expired access cookies renewed before page rendering');
 for(const p of ['/home','/brand-owner-note','/integrated-brand-brain/roadmap','/integrated-brand-brain/brand-brain','/agents/graphic-designer','/agents/campaign-designer','/services/social-networks','/services/architecture','/services/metaverse','/api/voice/status','/api/health']){
  const res=await fetch(base+p,{headers:webHeaders,redirect:'manual'});const body=await res.text();
  assert.equal(res.status,200,`${p}: ${res.status} ${body.slice(0,200)}`);
  assert.ok(!body.includes('NEXT_HTTP_ERROR_FALLBACK;500'),p);
  if(process.env.SMOKE_PWA==='1' && p==='/home'){
   const header=body.match(/<header\b[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/header>/);
   assert.ok(header,'App header missing');
   assert.ok(!/\b(sticky|fixed)\b/.test(header[1]),'Header should scroll with the page');
   assert.ok(header[2].includes('دانلود اپلیکیشن'),'Install app button missing');
   assert.ok(header[2].includes('backdrop-blur-xl'),'Glass button styling missing');
   console.log('PWA glass button and non-sticky header verified');
  }
  console.log(p, res.status, p.endsWith('/status')?body:'');
 }
 const media=require('/app/assets/nazari/catalog.json');
 const asset=media[0].id;
 const image=await fetch(base+'/api/brand-media/nazari/'+asset,{headers:webHeaders});
 assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/webp');
 console.log('Private Nazari image verified');
 const anon=await fetch(base+'/api/brand-media/nazari/'+asset,{redirect:'manual'});assert.equal(anon.status,401);
 const videos=require('/app/assets/nazari/videos.json');
 const video=await fetch(base+'/api/brand-media/nazari/'+videos[0].id,{headers:{...webHeaders,Range:'bytes=0-1023'}});
 assert.equal(video.status,206);assert.equal(video.headers.get('content-type'),'video/mp4');
 assert.equal((await video.arrayBuffer()).byteLength,1024);
 console.log('Private Nazari video range playback verified');
 if(process.env.SMOKE_PUBLIC_ORIGIN){
  const login=await fetch(base+'/login');const html=await login.text();
  assert.equal(login.status,200);assert.match(html,/minLength="6"/i);
  if(process.env.SMOKE_PWA==='1'){
   assert.match(html, /data-pwa-install-banner/);
   assert.ok(html.includes('min-h-12 w-full'), 'Mobile install button missing on login');
   console.log('Public login: global mobile PWA banner verified');
  }
  console.log('Public login form: minimum password length 6 verified');
 }
 if(process.env.SMOKE_CHAT==='1'){
  const res=await fetch(base+'/api/brain/stream',{method:'POST',headers:{...webHeaders,'Content-Type':'application/json'},body:JSON.stringify({prompt:'رنگ اصلی برند نظری چیست؟ فقط نام رنگ و کد آن را بگو.',history:[]}),signal:AbortSignal.timeout(180000)});
  const body=await res.text();assert.equal(res.status,200,body);
  const events=body.trim().split('\n').map(line=>JSON.parse(line));
  const error=events.find(e=>e.type==='error');assert.ok(!error,JSON.stringify(error));
  assert.ok(events.some(e=>e.type==='done'),body.slice(-800));
  console.log('Brand Brain live response verified:',events.filter(e=>e.type==='delta').map(e=>e.text).join(''));
 }
 console.log('Nazari deployment smoke checks passed');
}
main().catch(e=>{console.error(e.message);process.exit(1)});
