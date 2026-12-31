"""Run after the static build. Only local HTML and simulated API responses."""
import json, pathlib, threading, http.server
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
headers=json.loads((root/'vercel.json').read_text())['headers'][0]['headers']
class Server(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(root/'public-build'),**kwargs)
    def end_headers(self):
        for h in headers: self.send_header(h['key'],h['value'])
        super().end_headers()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=srv.serve_forever,daemon=True).start()
def mock(route):
    req=route.request
    hdr={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,PUT,OPTIONS'}
    if req.method=='OPTIONS':return route.fulfill(status=204,headers=hdr)
    if '/token?' in req.url: result=dict(access_token='fixture',expires_in=100,user={'id':'test'})
    elif '/logout' in req.url: result={}
    else:
        p=req.post_data_json
        assert req.headers['authorization']=='Bearer fixture'
        if p['op']=='list':result=[dict(name='Alpha',id='A'),dict(name='Beta',id='B')]
        else:
            owner=p['org']=='A'
            result=dict(role='owner' if owner else 'viewer',name='Alpha' if owner else 'Beta',color='#123456',
                team=[] if owner else None,charges=[] if owner else None,events=[] if owner else None,
                licenses=[dict(id='x',module='room',domain='shop.example',available=True,enabled=p['payload'].get('enabled',True),starts='2026-01-01',ends='2027-01-01',reference='A001',terms='<b>Text</b>',cents=29900,cadence='once')] if owner else [])
    route.fulfill(json=result,headers=hdr)
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in [390,1440]:
        page=browser.new_page(viewport={'width':width,'height':900})
        page.set_default_timeout(3000)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.route('https://*.supabase.co/**',mock)
        page.goto('http://127.0.0.1:%s/portal/'%srv.server_port)
        page.fill('#email','user@example.invalid')
        page.fill('#password','test')
        page.click('#signIn')
        page.get_by_text('Modul deaktivieren').click()
        page.get_by_text('Modul freischalten').wait_for()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.get_by_role('button',name='Verträge').click()
        assert '<b>Text</b>' in page.inner_text('#panel')
        for area in ['Team','Abrechnung','Branding','Protokoll']:
            page.get_by_role('button',name=area).click()
            assert page.inner_text('#panel h2')==area
        page.select_option('#org','B')
        page.get_by_text('Noch keine freigegebenen Verträge.').wait_for()
        assert page.locator('#tabs button').count()==1
        assert 'A001' not in page.content().split('<script>')[0]
        page.click('#logout')
        assert page.is_visible('#login') and not page.inner_text('#panel') and not errors,errors
        print(width,'OK')
        page.close()
    browser.close()
srv.shutdown()
