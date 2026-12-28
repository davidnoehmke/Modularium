import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const html=readFileSync(new URL('../portal/real-estate/index.html',import.meta.url),'utf8');
class Item {
 children=[];style={};value='';textContent='';hidden=false;
 setAttribute(){} append(x){this.children.push(x)} replaceChildren(){this.children=[];this.textContent='';this.value=''}
 add(o){if(!this.children.length)this.value=o.value;this.append(o)}
}
const elements=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(([,id])=>[id,new Item()]));
const env=createContext({document:{getElementById:id=>elements[id],createElement:()=>new Item()},window:{addEventListener(){}},location:{search:''},URLSearchParams,Option:class{constructor(t,v){this.value=v;this.textContent=t}},setTimeout:()=>0,clearTimeout(){},AbortSignal,crypto:{randomUUID},fetch:async()=>{throw Error('demo must not call network')}});
runInContext(html.split('<script>')[1].split('</script>')[0],env);
const run=x=>runInContext(x,env);
run('startDemo()');
assert.equal(run("list('properties').length"),3);
await run("save('properties',{title:'Test',status:'draft',city:'Test',kind:'Haus',offer:'Kauf',price:100,area:50})");
assert.equal(run("list('properties').length"),4);
await run("save('clients',{name:'Test lead',stage:'new'})");
assert.equal(run("list('clients').length"),3);
run("org.role='client';render()");
assert.equal(run("list('properties').length"),1);
assert.equal(run("list('clients').length"),1);
await assert.rejects(run("save('properties',{title:'Denied'})"));
await run("save('viewings',{client:'c1',property:'p1',starts:'2099-01-01T12:00:00Z',status:'requested'})");
assert.equal(run("list('viewings').length"),2);
await assert.rejects(run("save('viewings',{status:'confirmed'},'v1')"));
run("org.role='owner'");
await run("setAssignment(data.assignments[0],false)");
run("org.role='client'");
assert.equal(run("list('properties').length"),0);
run('reset()');
assert.equal(elements.login.hidden,false);
assert.equal(elements.panel.children.length,0);
console.log('Real Estate logic: demo CRUD, role filtering, viewing request and access revocation passed.');
