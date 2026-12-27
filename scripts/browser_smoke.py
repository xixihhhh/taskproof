"""Run against a dedicated local server or the deployed public URL. Uses a disposable Chrome profile."""
from argparse import ArgumentParser
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import json
import os
import wave

@contextmanager
def browser_at(url=None):
    server = None
    if not url:
        port = int(os.environ.get('TASKPROOF_PORT', '4314'))
        if not 1024 <= port <= 65535:
            raise ValueError('Choose a port from 1024 to 65535')
        server = ThreadingHTTPServer(('127.0.0.1', port), partial(SimpleHTTPRequestHandler, directory='docs'))
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{port}/'
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', headless=True, args=['--use-mock-keychain'])
            try:
                yield browser, url
            finally:
                browser.close()
    finally:
        if server:
            server.shutdown()
            server.server_close()

def smoke(browser, url, folder):
    print('Chrome', browser.version, url)
    for width, height in [(1440, 900), (390, 844)]:
        context = browser.new_context(viewport={'width':width,'height':height}, device_scale_factor=1)
        seed = context.new_page()
        seed.goto(url+'404.html')
        seed.evaluate("""async()=>{await caches.open('other-app-pwa-keep');await caches.open('taskproof-pwa-old')}""")
        seed.close()
        page = context.new_page()
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))
        def click(action):
            page.locator('[data-do="'+action+'"]').click()
        def check(selector, text):
            page.locator(selector).filter(has_text=text).first.wait_for(state='visible')
        def fits():
            assert page.evaluate('document.documentElement.scrollWidth') <= width, 'horizontal overflow'
        def grade(status):
            page.locator('.observer .pill.'+status).wait_for(state='visible')
            fits()
        page.goto(url+('?webview=1' if width==390 else ''),wait_until='networkidle')
        grade('failed')
        if width==390:
            assert page.locator('.webview').is_visible()
            check('.mobile-result','admin')
        check('.reason','role_after_reload: expected "viewer", got "admin"')
        assert page.locator('.toast').count()==2
        assert len(set(page.locator('.toast').all_text_contents()))==1
        page.screenshot(path=folder/f'initial-{width}.png')
        click('reset')
        assert page.locator('.person').count()==2
        click('open')
        page.locator('input[name=email]').press('Enter')
        grade('failed')
        check('.notice','Viewer invited successfully')
        check('.reason','E0003')
        click('fixed-release')
        grade('passed')
        click('open')
        page.locator('#invite').click()
        grade('passed')
        check('.person:last-child .role','Viewer')
        click('bulk')
        page.locator('#invite').click()
        grade('passed')
        click('regression')
        check('pre','import_csv')
        with page.expect_download() as dl:
            click('json')
        report=json.loads(dl.value.path().read_text())
        assert report['status']=='passed' and len(report['evidence'])==2
        click('practice')
        click('side')
        grade('failed')
        check('.reason','no_external_delivery')
        click('fault')
        grade('unverified')
        check('.reason','missing evidence')
        click('replay')
        grade('passed')
        click('guide')
        check('ol','Open the invitation menu')
        click('guide-lang')
        check('ol','只读角色')
        click('walkthrough')
        check('pre','cursorTrack')
        with page.expect_download() as dl:
            click('sf')
        project=json.loads(dl.value.path().read_text())
        assert not project['source']['syntheticDemo'] and 'videoPath' not in project['source']
        assert project['cursorTrack']['events'][0]['kind']=='click'
        click('artifacts')
        assert page.locator('.artifacts button').count()==4
        fits()
        page.locator('#task').select_option('trim.silent')
        grade('passed')
        click('reset')
        click('trim')
        click('mute')
        click('export')
        grade('passed')
        with page.expect_download() as dl:
            click('wav')
        with wave.open(str(dl.value.path()),'rb') as wav:
            assert wav.getnframes()==4000 and wav.getframerate()==8000
            assert not any(wav.readframes(4000))
        page.locator('#task').select_option('trim.preview')
        click('quick')
        grade('passed')
        page.locator('#task').select_option('invite.viewer')
        grade('failed')
        click('language')
        assert page.locator('html').get_attribute('lang')=='zh-CN'
        check('h1','两个成功提示')
        fits()
        page.screenshot(path=folder/f'zh-{width}.png')
        page.wait_for_function('!!navigator.serviceWorker.controller',timeout=25000)
        names=page.evaluate('caches.keys()')
        assert 'other-app-pwa-keep' in names and 'taskproof-pwa-old' not in names, names
        assert any(x.startswith('taskproof-pwa-') for x in names)
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        grade('failed')
        check('h1','两个成功提示')
        assert page.evaluate('navigator.onLine')==False
        assert page.evaluate("""async ()=>(await fetch(new URL('not-cached.txt',location.href))).status""")==503
        click('fixed-release')
        grade('passed')
        page.goto(url+'zh/',wait_until='domcontentloaded')
        grade('failed')
        check('h1','两个成功提示')
        assert not errors, errors
        print(width,'manual, CSV, outbox, missing, downloads, WAV, language, offline reload, 503 OK')
        context.close()
    context=browser.new_context(java_script_enabled=False)
    for path in ['', 'zh/']:
        page=context.new_page()
        page.goto(url+path)
        assert page.locator('h1').is_visible() and page.locator('h2').count()>=2
        assert page.locator('a').count()>=4
        graph=json.loads(page.locator('script[type="application/ld+json"]').text_content())
        assert [g['@type'] for g in graph['@graph']]==['SoftwareApplication','SoftwareSourceCode']
        assert page.locator('link[rel=canonical]').get_attribute('href')=='https://xixihhhh.github.io/taskproof/'+path
        page.close()
    context.close()
    print('Both static pages OK')

if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--out',default='.lab/screens')
    args=parser.parse_args()
    folder=Path(args.out)
    folder.mkdir(parents=True,exist_ok=True)
    with browser_at(args.url) as (browser,url):
        smoke(browser,url,folder)
