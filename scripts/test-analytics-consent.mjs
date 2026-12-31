import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { publicFiles } from './public-files.mjs';

const root = new URL('../public-build/', import.meta.url);
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const headers = Object.fromEntries(config.headers[0].headers.map(x => [x.key, x.value]));
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}), args: ['--no-sandbox'] });
const host = 'https://www.modularium.io';
let tests = 0;
// The enable-only fixture never contacts a real Google endpoint. It preserves the
// existing consent regression suite while the shipped site stays paused.
async function context(hostname = host, width = 390, enabledFixture = false) {
  const c = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  const calls = [];
  await c.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === hostname) {
      let path = url.pathname.replace(/^\//, '');
      if (!path || path.endsWith('/')) path += 'index.html';
      if (path === '_vercel/speed-insights/script.js') return route.fulfill({contentType:'text/javascript',body:''});
      if (!publicFiles.includes(path)) return route.fulfill({status:404,body:''});
      const ext=path.split('.').pop();
      const responseHeaders = enabledFixture ? {...headers,
        'Content-Security-Policy':headers['Content-Security-Policy']
          .replace("script-src 'self'", "script-src 'self' https://www.googletagmanager.com")
          .replace("img-src 'self'", "img-src 'self' https://www.googletagmanager.com https://*.google-analytics.com")
          .replace("connect-src 'self'", "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com")
      } : headers;
      let body = readFileSync(new URL(path,root));
      if (enabledFixture && path === 'analytics-consent.js') {
        body = body.toString().replace('const analyticsEnabled = false;', 'const analyticsEnabled = true;');
      }
      return route.fulfill({headers:responseHeaders,contentType:({html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg'})[ext]||'text/plain',body});
    }
    calls.push(url.href);
    if(url.hostname==='www.googletagmanager.com' && url.pathname==='/gtag/js') {
      return route.fulfill({contentType:'text/javascript',body:`(()=>{const q=window.dataLayer||[];for(const a of q){if(a[0]==='event'&&a[1]==='page_view'&&!window['ga-disable-G-CHVKM1HS90']) {document.cookie='_ga=mock; Path=/; Secure';document.cookie='_ga_CHVKM1HS90=mock; Path=/; Secure';fetch('https://region1.google-analytics.com/g/collect?tid=G-CHVKM1HS90',{mode:'no-cors'});}}})();`});
    }
    return route.fulfill({status:204,body:''});
  });
  const page=await c.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(String(e)));
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.blockedURI));});
  return {c,page,calls,errors};
}
const tagCalls = calls => calls.filter(u=>u.includes('/gtag/js'));
const collect = calls => calls.filter(u=>u.includes('/g/collect'));
const settle = p=>p.waitForTimeout(200);
const enabledContext = (hostname = host, width = 390) => context(hostname,width,true);
const googleCalls = calls => calls.filter(u=>/google(?:tagmanager|analytics|-analytics)\.com|\.google\.com/.test(u));
async function test(name, fn) { await fn(); tests++; console.log('PASS', name); }
try {
  await test('all 12 pages contain exactly one same-origin head loader', async()=>{
    const files=publicFiles.filter(f=>f.endsWith('.html') && !['lizenzen/index.html','lizenzen/real-estate/index.html','portal/index.html','portal/real-estate/index.html','solutions/real-estate/index.html'].includes(f));
    assert.equal(files.length,12);
    for(const f of files){ const h=readFileSync(new URL(f,root),'utf8'); assert.equal((h.match(/<script defer src="\/analytics-consent.js"><\/script>/g)||[]).length,1); assert.ok(h.indexOf('/analytics-consent.js')<h.indexOf('</head>')); assert.ok(!h.includes('googletagmanager.com/gtm.js')); }
  });
  await test('shipped CSP blocks Google scripts, pixels and connections and preserves Supabase',async()=>{
    const policy=headers['Content-Security-Policy'];
    assert.doesNotMatch(policy,/google(?:tagmanager|-analytics)\.com|\*\.google\.com/);
    assert.match(policy,/connect-src 'self' https:\/\/uwcqgbzximpatignievp\.supabase\.co/);
  });
  await test('paused production: every public HTML page sends no Google traffic',async()=>{
    const {c,page:p,calls}=await context();
    for(const f of publicFiles.filter(f=>f.endsWith('.html'))){
      await p.goto(host+'/'+f.replace(/index\.html$/,''));await settle(p);
      assert.equal(googleCalls(calls).length,0);
      assert.equal(await p.locator('#modularium-google-tag').count(),0);
      assert.equal(await p.getByRole('button',{name:'Analyse erlauben'}).count(),0);
      if(!['portal/index.html','lizenzen/index.html','lizenzen/real-estate/index.html','portal/real-estate/index.html','solutions/real-estate/index.html'].includes(f)){
        assert.equal(await p.evaluate(()=>window['ga-disable-G-CHVKM1HS90']),true);
        assert.equal(await p.getByRole('link',{name:'Google Analytics vorübergehend deaktiviert'}).count(),1);
      }
    }
    await c.close();
  });
  await test('paused production: prior consent and GA cookies are invalidated, no tracking on reload',async()=>{
    const {c,page:p,calls}=await context();const at=Date.now();
    await c.addCookies([
      {name:'modularium_analytics_grant',value:String(at),url:host,secure:true},
      {name:'_ga',value:'fixture',url:host,secure:true},
      {name:'_ga_CHVKM1HS90',value:'fixture',url:host,secure:true}
    ]);
    await p.addInitScript(at=>{if(!sessionStorage.getItem('seeded')){
      sessionStorage.setItem('seeded','1');
      localStorage.setItem('modularium.analytics-consent.v1',JSON.stringify({choice:'granted',at}));
    }},at);
    await p.goto(host);await settle(p);
    assert.equal(await p.evaluate(()=>localStorage.getItem('modularium.analytics-consent.v1')),null);
    assert.equal((await c.cookies()).filter(x=>x.name.startsWith('_ga')||x.name==='modularium_analytics_grant').length,0);
    await p.reload();await p.goto(host+'/solutions/white-label/');await settle(p);
    assert.equal(googleCalls(calls).length,0);
    await p.goto(host);
    await p.locator('.menu').click();assert.equal(await p.locator('.menu').getAttribute('aria-expanded'),'true');
    await c.close();
  });
  await test('no consent and rejection, persistence across pages',async()=>{
    const {c,page:p,calls}=await enabledContext(); await p.goto(host); await settle(p);
    assert.equal(tagCalls(calls).length,0); assert.equal(collect(calls).length,0);
    assert.equal(await p.locator('.analytics-consent').isVisible(),true);
    await p.getByRole('button',{name:'Ablehnen',exact:true}).click();
    assert.equal(await p.locator('.analytics-consent').isVisible(),false);
    await p.goto(host+'/solutions/white-label/'); await settle(p);
    assert.equal(tagCalls(calls).length,0); assert.equal(collect(calls).length,0);
    assert.equal(await p.locator('.analytics-consent').isVisible(),false);
    assert.equal((await c.cookies()).filter(x=>x.name.startsWith('_ga')).length,0);
    await c.close();
  });
  await test('consent loads one correct tag, page_view once, no query or hash, no ads',async()=>{
    const {c,page:p,calls,errors}=await enabledContext();
    await p.goto(host+'/?private=example#demo'); await settle(p);
    await p.getByRole('button',{name:'Analyse erlauben'}).click();await p.waitForTimeout(500);
    assert.equal(tagCalls(calls).length,1); assert.equal(collect(calls).length,1);
    const q=await p.evaluate(()=>window.dataLayer.map(x=>Array.from(x)));
    assert.equal(q[0][0],'consent'); assert.equal(q[0][2].analytics_storage,'denied');
    assert.equal(q[1][2].analytics_storage,'granted');assert.equal(q[1][2].ad_storage,'denied');
    const config=q.find(x=>x[0]==='config');assert.equal(config[1],'G-CHVKM1HS90');assert.equal(config[2].send_page_view,false);assert.equal(config[2].allow_google_signals,false);assert.equal(config[2].allow_ad_personalization_signals,false);assert.equal(config[2].cookie_flags,'SameSite=Lax;Secure');
    assert.ok(q.some(x=>x[0]==='set'&&x[1]==='ads_data_redaction'&&x[2]===true));
    assert.ok(q.some(x=>x[0]==='set'&&x[1]==='url_passthrough'&&x[2]===false));
    const event=q.filter(x=>x[0]==='event'&&x[1]==='page_view');assert.equal(event.length,1);assert.equal(event[0][2].page_location,host+'/');
    assert.deepEqual(errors,[]); assert.deepEqual(await p.evaluate(()=>window.cspErrors),[]);
    await p.goto(host+'/solutions/white-label/');await p.waitForTimeout(300);
    assert.equal(tagCalls(calls).length,2);assert.equal(collect(calls).length,2);
    await p.getByRole('button',{name:'Datenschutzeinstellungen'}).click();
    await Promise.all([p.waitForNavigation(),p.getByRole('button',{name:'Ablehnen',exact:true}).click()]);
    await settle(p);
    assert.equal(tagCalls(calls).length,2); assert.equal(collect(calls).length,2);
    assert.equal((await c.cookies()).filter(x=>x.name.startsWith('_ga')).length,0);
    await p.reload();await settle(p);assert.equal(tagCalls(calls).length,2);
    await c.close();
  });
  await test('expired or invalid storage is denied, preview never sends',async()=>{
    const a=await enabledContext();await a.page.addInitScript(()=>localStorage.setItem('modularium.analytics-consent.v1',JSON.stringify({choice:'granted',at:1}))); await a.page.goto(host);await settle(a.page);assert.equal(tagCalls(a.calls).length,0);assert.equal(await a.page.locator('.analytics-consent').isVisible(),true);await a.c.close();
    const b=await enabledContext('https://preview.example'); await b.page.goto('https://preview.example');await b.page.getByRole('button',{name:'Analyse erlauben'}).click();await settle(b.page);assert.equal(tagCalls(b.calls).length,0);await b.c.close();
  });
  await test('local storage failure is fail-closed',async()=>{
    const {c,page:p,calls}=await enabledContext();await p.addInitScript(()=>{Object.defineProperty(Storage.prototype,'setItem',{value(){throw new Error('test storage blocked')},configurable:true});});
    await p.goto(host);await p.getByRole('button',{name:'Analyse erlauben'}).click();await settle(p);
    assert.equal(tagCalls(calls).length,0); assert.match(await p.locator('.analytics-consent-status').innerText(),/nicht gespeichert/);
    await c.close();
  });
  for (const alsoBlockRemoval of [false,true]) await test('previous grant and failed rejection write: '+(alsoBlockRemoval?'cookie invalidation fallback':'remove old grant'),async()=>{
    const {c,page:p,calls}=await enabledContext();await p.goto(host);
    await p.getByRole('button',{name:'Analyse erlauben'}).click();await p.waitForTimeout(300);
    assert.equal(tagCalls(calls).length,1);assert.equal((await c.cookies()).some(x=>x.name==='modularium_analytics_grant'),true);
    await p.evaluate(block=>{Object.defineProperty(Storage.prototype,'setItem',{value(){throw new Error('test storage blocked')},configurable:true});if(block)Object.defineProperty(Storage.prototype,'removeItem',{value(){throw new Error('test removal blocked')},configurable:true});},alsoBlockRemoval);
    await p.getByRole('button',{name:'Datenschutzeinstellungen'}).click();
    await p.getByRole('button',{name:'Ablehnen',exact:true}).click();
    assert.equal(await p.evaluate(()=>window['ga-disable-G-CHVKM1HS90']),true);
    assert.equal((await c.cookies()).some(x=>x.name==='modularium_analytics_grant'),false);
    assert.equal((await c.cookies()).filter(x=>x.name.startsWith('_ga')).length,0);
    await p.goto(host+'/solutions/white-label/');await settle(p);
    assert.equal(tagCalls(calls).length,1); assert.equal(collect(calls).length,1);
    assert.equal(await p.locator('.analytics-consent').isVisible(),true);await c.close();
  });
  await test('cross-tab withdrawal stops live tag in the other tab',async()=>{
    const {c,page:p,calls}=await enabledContext();await p.goto(host);
    await p.getByRole('button',{name:'Analyse erlauben'}).click();await p.waitForTimeout(300);
    const p2=await c.newPage();await p2.goto(host+'/solutions/white-label/');await p2.waitForTimeout(300);
    assert.equal(tagCalls(calls).length,2);
    await p2.getByRole('button',{name:'Datenschutzeinstellungen'}).click();
    await Promise.all([p.waitForNavigation(),p2.waitForNavigation(),p2.getByRole('button',{name:'Ablehnen',exact:true}).click()]);
    await settle(p);assert.equal(tagCalls(calls).length,2);
    assert.equal((await c.cookies()).filter(x=>x.name.startsWith('_ga')).length,0);
    await c.close();
  });
  await test('mobile equal buttons and existing navigation/demo remain usable',async()=>{
    const {c,page:p}=await enabledContext(); await p.goto(host);const a=await p.getByRole('button',{name:'Ablehnen',exact:true}).boundingBox();const b=await p.getByRole('button',{name:'Analyse erlauben'}).boundingBox();assert.equal(a.width,b.width);assert.ok(a.height>=44&&b.height>=44);
    await p.getByRole('button',{name:'Ablehnen',exact:true}).click();
    await p.locator('.menu').click();assert.equal(await p.locator('.menu').getAttribute('aria-expanded'),'true');
    await p.locator('.menu').click();await p.locator('#price').fill('200');assert.match(await p.locator('#margin').innerText(),/135/);
    await p.goto(host+'/solutions/white-label/');assert.ok(await p.locator('a[href^="mailto:"]').count()>0);await c.close();
  });
  console.log(tests+' browser checks passed; intercepted Google only.');
} finally { await browser.close(); }
