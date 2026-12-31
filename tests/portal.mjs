import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../portal/index.html',import.meta.url),'utf8');
const elements={};
class Item {
  children=[];style={};value='';textContent='';
  setAttribute(){}
  append(x){this.children.push(x)}
  replaceChildren(){this.children=[];this.textContent='';this.value=''}
  add(o){if(!this.children.length)this.value=o.value;this.append(o)}
  get selectedOptions(){return this.children.filter(o=>o.value===this.value)}
}
for(const [,id] of html.matchAll(/ id="(\w+)"/g))elements[id]=new Item();
const env={
 document:{getElementById:id=>elements[id],createElement:()=>new Item()},
 window:{addEventListener(){}}, Option:class{constructor(t,v){this.value=v;this.textContent=t}},
 setTimeout:()=>0,clearTimeout(){},AbortSignal,
 async fetch(url,options){
  const payload=JSON.parse(options.body);
  let result;
  if(url.includes('/token?'))result={access_token:'fixture',user:{id:'user'},expires_in:100};
  else if(payload.op==='list')result=[{name:'Alpha',id:'A'},{name:'Beta',id:'B'}];
  else if(payload.org==='A')result={name:'Alpha',role:'owner',color:'#123456',licenses:[{
   id:'test',module:'room',domain:'shop.example',available:true,enabled:payload.payload.enabled??true,
   reference:'A001',terms:'<b>Text</b>',cents:29900,cadence:'once'}],team:[],charges:[],events:[]};
  else result={name:'Beta',role:'viewer',licenses:[]};
  return {ok:true,json:async()=>result};
 }
};
runInNewContext(html.split('<script>')[1].split('</script>')[0],env);
elements.signin.onsubmit({preventDefault(){}});
await new Promise(r=>setImmediate(r));
assert.equal(elements.tabs.children.length,6);
assert.equal(elements.brand.textContent,'Alpha');
const toggle=()=>elements.panel.children[1].children.at(-1);
assert.equal(toggle().textContent,'Modul deaktivieren');
await toggle().onclick();
assert.equal(toggle().textContent,'Modul freischalten');
for(let i=1;i<6;i++)elements.tabs.children[i].onclick();
elements.org.value='B';
await elements.org.onchange();
assert.equal(elements.tabs.children.length,1);
assert.equal(elements.brand.textContent,'Beta');
elements.logout.onclick();
assert.equal(elements.panel.children.length,0);
assert.equal(elements.org.children.length,0);
assert.equal(elements.login.hidden,false);
console.log('Portal UI logic passed with mocked API');
