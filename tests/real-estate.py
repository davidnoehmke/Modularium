import os,json,pathlib,threading,http.server
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
headers=json.loads((root/'vercel.json').read_text())['headers'][0]['headers']
class Server(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root/'public-build'),**kwargs)
    def end_headers(self):
        for h in headers: self.send_header(h['key'],h['value'])
        super().end_headers()
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(url+'/solutions/real-estate/')
    page.get_by_role('link',name='Interaktive Demo öffnen').click()
    page.get_by_role('heading',name='Modularium Immobilien · DEMO').wait_for()
    page.get_by_role('button',name='Immobilien',exact=True).click()
    page.get_by_text('Neues Objekt',exact=True).click()
    page.get_by_label('Titel',exact=True).first.fill('Testobjekt')
    page.get_by_label('Ort',exact=True).first.fill('Teststadt')
    page.get_by_label('Preis / Monatsmiete (€)',exact=True).first.fill('200000')
    page.get_by_label('Fläche (m²)',exact=True).first.fill('80')
    page.get_by_role('button',name='Speichern',exact=True).first.click()
    page.get_by_role('heading',name='Testobjekt').wait_for()
    page.get_by_role('button',name='CRM',exact=True).click()
    page.get_by_text('Neuer Interessent',exact=True).click()
    page.get_by_label('Name',exact=True).first.fill('Testkunde')
    page.get_by_role('button',name='Speichern',exact=True).first.click()
    page.get_by_role('heading',name='Testkunde').wait_for()
    page.get_by_label('Demo-Perspektive').select_option('client')
    page.get_by_role('button',name='Immobilien',exact=True).click()
    assert page.get_by_role('heading',name='Musterwohnung am Stadtpark').count()==1
    assert page.get_by_role('heading',name='Testobjekt').count()==0
    assert page.get_by_role('button',name='CRM',exact=True).count()==0
    page.get_by_role('button',name='Besichtigungen',exact=True).click()
    page.get_by_label('Wunschtermin (lokale Zeitzone)').fill('2099-01-01T12:00')
    page.get_by_label('Hinweis').fill('Testwunsch')
    page.get_by_role('button',name='Anfrage speichern').click()
    page.get_by_text('Testwunsch',exact=True).wait_for()
    assert page.get_by_role('button',name='Status speichern').count()==0
    page.get_by_label('Demo-Perspektive').select_option('owner')
    page.get_by_role('button',name='Besichtigungen',exact=True).click()
    page.get_by_label('Status',exact=True).last.select_option('confirmed')
    page.get_by_role('button',name='Status speichern').last.click()
    page.get_by_role('heading',name='Musterwohnung am Stadtpark · Bestätigt').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    page.get_by_role('button',name='Abmelden').click()
    page.get_by_role('heading',name='Immobilienportal').wait_for()
    browser.close()
server.shutdown()
print('Real Estate: mobile demo, add property and lead, client filtering, request and confirm, logout passed')
