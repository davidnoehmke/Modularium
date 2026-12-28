import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:3000'
const server=createServer((req,res)=>{
 const path=new URL(req.url,base).pathname
 if(!['/portal/','/authenticator/','/authenticator/style.css'].includes(path)){res.writeHead(404);res.end();return}
 let html=readFileSync('.'+path+(path.endsWith('/')?'index.html':''),'utf8')
 html=html.replace(/https:\/\/[a-z]+\.supabase\.co/g,'http://127.0.0.1:54321').replace(/sb_publishable_[\w-]+/,process.env.ANON_KEY).replace('https://modularium-nine.vercel.app/portal/',base+'/portal/')
 res.setHeader('content-type',path.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(html)
})
server.listen(3000,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.setDefaultTimeout(12000)
 const email=randomUUID()+'@example.test',password=randomUUID()
 await page.goto(base+'/portal/#registrieren')
 await page.fill('#email',email);await page.fill('#password',password);await page.fill('#repeat',password)
 await page.click('#signIn')
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Postfach'))
 const mail='http://127.0.0.1:54324/api/v1'
 const msg=(await (await fetch(mail+'/messages')).json()).messages.find(m=>m.To.some(t=>t.Address===email))
 assert(msg)
 const body=(await (await fetch(mail+'/message/'+msg.ID)).json()).HTML
 const link=new URL(body.match(/href="([^"]+verify[^"]+)"/i)[1].replaceAll('&amp;','&'))
 assert(['localhost','127.0.0.1'].includes(link.hostname))
 await page.goto(link.href)
 await page.fill('#email',email);await page.fill('#password',password);await page.click('#signIn')
 await page.waitForSelector('#proof')
 const secret=(await page.innerText('#setup code')).trim()
 assert(/^[A-Z2-7]+=*$/.test(secret),'setup key format')
 const device=await browser.newPage({viewport:{width:375,height:812}})
 await device.goto(base+'/authenticator/')
 await device.click('#add')
 const vault=randomUUID()
 for(const [id,value] of Object.entries({name:'Trial',user:'Test',secret,pass:vault,repeat:vault}))await device.fill('#'+id,value)
 await device.click('form button')
 await device.waitForSelector('#lock')
 await device.click('#lock');await device.click('#add')
 await device.fill('#pass',vault);await device.click('form button')
 await device.waitForSelector('#lock')
 await device.waitForFunction(()=>/^[0-9]{3} [0-9]{3}$/.test(document.querySelector('#code').textContent)&&Date.now()%30000<27000)
 const code=(await device.innerText('#code')).replace(' ','')
 await page.fill('#otp',code);await page.click('#proof button')
 await page.click('#trialBody button');await page.getByText('Token einlösen',{exact:false}).click()
 for(let n=1;n<=5;n++){
 await page.fill('[name=title]','Artikel '+n);await page.fill('[name=price]','1.99')
 await page.click('#trialBody button')
 await page.getByText(n+' / 5 Produkte',{exact:false}).waitFor()
 }
 assert.equal(await page.locator('#trialBody form').count(),0)
 await page.click('#logout');await page.waitForSelector('#login')
 console.log('PASS mobile registration, confirmation, vault relock, TOTP, trial and sign-out')
}finally{await browser.close();server.close()}
