import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { runInNewContext } from 'node:vm';
import { publicFiles } from './public-files.mjs';

const root = new URL('../public-build/', import.meta.url);
const js = readFileSync(new URL('analytics-consent.js',root),'utf8');
const policy = JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
  .headers.find(rule=>rule.source==='/(.*)').headers.find(h=>h.key==='Content-Security-Policy').value;
assert.doesNotMatch(policy,/google(?:tagmanager|-analytics)\.com|\*\.google\.com/);
assert.match(policy,/connect-src 'self' https:\/\/uwcqgbzximpatignievp\.supabase\.co/);

for (const file of publicFiles.filter(f=>f.endsWith('.html'))) {
  const html=readFileSync(new URL(file,root),'utf8');
  assert.doesNotMatch(html,/<script[^>]+src=["']https:\/\/(?:[^/]*\.)?google(?:tagmanager|-analytics)\.com/i);
  const optional = ['portal/index.html','lizenzen/index.html','lizenzen/real-estate/index.html','portal/real-estate/index.html','solutions/real-estate/index.html'].includes(file);
  assert.equal((html.match(/<script defer src="\/analytics-consent.js"><\/script>/g)||[]).length,optional?0:1);
}

const at = Date.now(), key = 'modularium.analytics-consent.v1', grant = 'modularium_analytics_grant', disable = 'ga-disable-G-CHVKM1HS90';
function simulate({hostname='www.modularium.io',choice=null,blockStorage=false,blockCookie=false,existingGrant=false,privacyPage=false}={}) {
  const cookies=new Map(),storage=new Map(),created=[],appended=[],listeners={},privacyNotices=[];
  if(choice) storage.set(key,JSON.stringify({choice,at}));
  if(existingGrant) cookies.set(grant,String(at));
  cookies.set('_ga','old');cookies.set('_ga_CHVKM1HS90','old');cookies.set('unrelated','stay');
  const window={addEventListener:(event,fn)=>listeners[event]=fn};
  const document={
    head:{append(){throw new Error('External script appended while paused');}},
    body:{append(node){appended.push(node);}},
    querySelector(){return null;},
    querySelectorAll(){return privacyPage?[{textContent:'Optionale Reichweitenmessung mit Google Analytics 4',after:node=>privacyNotices.push(node)}]:[];},
    createElement(tag){created.push(tag);return {tag,setAttribute(){}};},
    addEventListener:(event,fn)=>listeners[event]=fn,
    visibilityState:'visible',
    get cookie(){return [...cookies].map(([k,v])=>k+'='+v).join('; ');},
    set cookie(v){if(blockCookie) throw Error('cookie blocked');const [pair]=v.split(';');const [k,val]=pair.split('=');if(v.includes('Max-Age=0')) cookies.delete(k);else cookies.set(k,val);}
  };
  const ctx={window,document,location:{protocol:'https:',hostname,pathname:privacyPage?'/datenschutz/':'/'},localStorage:{
    getItem:k=>storage.get(k)??null,
    setItem(k,v){if(blockStorage)throw Error('storage blocked');storage.set(k,v);},
    removeItem(k){if(blockStorage)throw Error('storage blocked');storage.delete(k);}
  },Date,URL,BroadcastChannel:class{}};
  runInNewContext(js,ctx);
  assert.equal(window[disable],true);
  assert.equal(window.gtag,undefined);
  assert.equal(window.dataLayer,undefined);
  assert.deepEqual(created,privacyPage?['a','p']:['a']);
  if(privacyPage) assert.match(privacyNotices[0].textContent,/Google Analytics 4 ist vorübergehend deaktiviert/);
  assert.equal(appended[0].href,'/datenschutz/');
  assert.match(appended[0].textContent,/vorübergehend deaktiviert/);
  listeners.pageshow(); listeners.visibilitychange();
  assert.equal(window[disable],true);
  assert.equal(cookies.get('unrelated'),'stay');
  return {cookies,storage};
}
const cases=[
  {},
  {privacyPage:true},
  {choice:'granted',existingGrant:true},
  {choice:'denied'},
  {choice:'granted',existingGrant:true,blockStorage:true},
  {choice:'granted',existingGrant:true,blockCookie:true},
  {choice:'granted',existingGrant:true,blockStorage:true,blockCookie:true},
  {hostname:'modularium-nine.vercel.app',choice:'granted',existingGrant:true}
];
for(const options of cases){
  const {cookies,storage}=simulate(options);
  if(!options.blockCookie && !options.hostname){
    for(const name of [grant,'_ga','_ga_CHVKM1HS90']) assert.equal(cookies.has(name),false);
  }
  if(options.choice==='granted' && options.existingGrant && !options.blockStorage) assert.equal(storage.has(key),false);
  if(options.choice==='denied') assert.equal(JSON.parse(storage.get(key)).choice,'denied');
}
console.log('PASS: '+cases.length+' paused-runtime storage cases, all public HTML and CSP verified; no external requests.');
