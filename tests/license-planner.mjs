import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../lizenzen/real-estate/index.html',import.meta.url),'utf8');
const estatePage=readFileSync(new URL('../solutions/real-estate/index.html',import.meta.url),'utf8');
const generic=readFileSync(new URL('../lizenzen/index.html',import.meta.url));
assert.match(estatePage,/href="\/lizenzen\/real-estate\/">Real-Estate-Lizenz anfragen/);
assert.match(html,/rel="canonical" href="https:\/\/www.modularium.io\/lizenzen\/real-estate\/"/);
assert.equal(createHash('sha1').update('blob '+generic.length+'\0').update(generic).digest('hex'),'c460318468feefc39ad4febcf94ed26e2dbccc36','Approved Room Studio tax wording remains independently pinned');
assert.doesNotMatch(html,/299\s*€|30 Tage testen|LEAF Room Studio/);
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,{hidden:false,textContent:'',disabled:false,removeAttribute(k){delete this[k];}}]));
const modules=[...html.matchAll(/<input type="checkbox"([^>]+)>/g)].map(([,attrs])=>({value:attrs.match(/value="([^"]+)"/)[1],checked:/\bchecked\b/.test(attrs)}));
for(const id of ['objects','team','tenants']){
  elements[id].value='';
  Object.defineProperties(elements[id],{valueAsNumber:{get(){return this.value===''?NaN:Number(this.value);}},validity:{get(){return {valid:this.value===''||(Number.isInteger(this.valueAsNumber)&&this.valueAsNumber>=1)};}}});
}
for(const id of ['term','integration','support','branding'])elements[id].value=id==='term'?'Pilot / Erstgespräch':'Im Erstgespräch klären';
let update,download,copied;
const document={getElementById:id=>elements[id],querySelectorAll:()=>modules,addEventListener:(event,fn)=>{if(event==='input')update=fn;},createElement(){return {click(){download=this.download;}}}};
const window={addEventListener(){}};
runInNewContext(script,{document,window,URL,Blob,setTimeout,navigator:{clipboard:{writeText:async text=>{copied=text;}}}});
const preview=()=>elements.preview.textContent,mail=()=>new URL(elements.mail.href);assert.match(html,/href="\/#kontakt">Kontakt zu Modularium öffnen/);
assert.match(elements.plan.textContent,/Real Estate Studio – individuelle Lizenzanfrage/);
assert.match(preview(),/Immobilienobjekte: Noch offen/);assert.match(preview(),/Einsatz: Pilot \/ Erstgespräch/);
assert.doesNotMatch(preview(),/299|Artikel:|Shop-Domains:/);
assert.match(preview(),/Betreff: Modularium \| Real Estate Studio/);assert.match(preview(),/individuelle White-Label-Lizenz/);assert.equal(mail().protocol,'mailto:');assert.equal(mail().pathname,'modularium.io@gmail.com');assert.match(mail().searchParams.get('subject'),/Real Estate Studio – individuelle Lizenzanfrage/);assert.match(mail().searchParams.get('body'),/individuelle White-Label-Lizenz/);assert.doesNotMatch(html,/@googlemail\.com/);
elements.objects.value='42';elements.team.value='5';elements.tenants.value='2';elements.branding.value='Eigene Marke und Domain';update();
assert.match(preview(),/Immobilienobjekte: 42/);assert.match(preview(),/Teammitglieder: 5/);assert.match(preview(),/Mandanten \/ Standorte: 2/);assert.match(preview(),/Eigene Marke und Domain/);assert.match(mail().searchParams.get('body'),/Immobilienobjekte: 42/);

for(const value of ['2.5','-1','0','9007199254740992']){elements.objects.value=value;update();assert.equal(elements.result.hidden,true);assert.equal(preview(),'');assert.equal(elements.mail.href,undefined);}
elements.objects.value='42';update();assert.equal(elements.result.hidden,false);
modules.forEach(m=>m.checked=false);update();assert.equal(elements.result.hidden,true);assert.equal(preview(),'');assert.equal(elements.mail.href,undefined);
modules.find(m=>m.value.startsWith('Room Studio')).checked=true;update();assert.match(preview(),/Room Studio \(projektbezogene Einbettung\)/);assert.equal(elements.result.hidden,false);assert.doesNotMatch(preview(),/299/);
await elements.copy.onclick();assert.equal(copied,preview());assert.match(elements['copy-status'].textContent,/Anfragetext kopiert/);elements.save.onclick();assert.equal(download,'Modularium-Real-Estate-Lizenzanfrage.txt');
console.log('PASS: independent real-estate route, approved public business address and mail draft, price-free inquiry, optional scope, validation, file draft, no email sent; existing Room Studio planner pinned after approved tax wording change.');
