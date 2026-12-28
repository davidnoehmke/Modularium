import assert from 'node:assert/strict'
import {randomUUID,webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const root='http://127.0.0.1:54321'
const mail='http://127.0.0.1:54324/api/v1'
const key=process.env.ANON_KEY
assert(key)
const email=randomUUID()+'@example.test',password=randomUUID()
async function api(path,body,access,fail=false){
 const r=await fetch(root+path,{method:body?'POST':'GET',headers:{apikey:key,Authorization:'Bearer '+(access||key),'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(fail){assert(r.status>=400&&r.status<500,path);return}
 assert(r.ok,path+' '+r.status)
 return r.json()
}
const cfg=await api('/auth/v1/settings')
assert(cfg.external.email&&!cfg.disable_signup&&cfg.mailer_autoconfirm===false)
const challenge=Buffer.from(await webcrypto.subtle.digest('SHA-256',Buffer.from(randomUUID()+randomUUID()))).toString('base64url')
const signup=await api('/auth/v1/signup?redirect_to='+encodeURIComponent('http://127.0.0.1:3000/portal/'),{email,password,code_challenge:challenge,code_challenge_method:'s256'})
assert(!signup.access_token)
const login='/auth/v1/token?grant_type=password'
await api(login,{email,password},null,true)
let message
for(let n=0;n<15&&!message;n++){
 const inbox=await (await fetch(mail+'/messages')).json()
 message=inbox.messages.find(m=>m.To.some(to=>to.Address===email))
 if(!message)await new Promise(r=>setTimeout(r,500))
}
assert(message)
const html=(await (await fetch(mail+'/message/'+message.ID)).json()).HTML
const link=new URL(html.match(/href="([^"]+verify[^"]+)"/i)[1].replaceAll('&amp;','&'))
assert(['localhost','127.0.0.1'].includes(link.hostname))
const confirmation=await fetch(link,{redirect:'manual'})
const back=new URL(confirmation.headers.get('location'))
assert(back.searchParams.has('code')&&back.pathname==='/portal/')
const session=await api(login,{email,password})
assert(session.user.email_confirmed_at)
const first=session.access_token
const trial='/rest/v1/rpc/modularium_trial'
await api(trial,{op:'issue'},first,true)
const f=await api('/auth/v1/factors',{factor_type:'totp',friendly_name:'Test',issuer:'Modularium'},first)
const js=readFileSync('authenticator/index.html','utf8').split('<script>')[1].split('const $=')[0]
const totp=vm.runInNewContext(js+';totp',{crypto:webcrypto})
const endpoint='/auth/v1/factors/'+f.id
const id=(await api(endpoint+'/challenge',{},first)).id
const second=(await api(endpoint+'/verify',{challenge_id:id,code:await totp(f.totp.secret,Date.now())},first)).access_token
assert(second)
const rpc=(op,payload={},fail=false)=>api(trial,{op,payload},second,fail)
const {ticket}=await rpc('issue')
assert(ticket)
const activated=await rpc('activate',{ticket})
assert(Math.abs(Date.parse(activated.ends)-Date.now()-86400000)<15000)
await rpc('activate',{ticket},true)
for(let i=1;i<=5;i++)assert.equal((await rpc('add',{title:'Item '+i,cents:100})).products.length,i)
await rpc('add',{title:'Six',cents:100},true)
assert.deepEqual(await api('/rest/v1/rpc/modularium_portal',{org:null,op:'list',payload:{}},second),[])
console.log('PASS email confirmation, MFA, trial, product limit and isolation')
