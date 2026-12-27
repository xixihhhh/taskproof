"""Record real Chrome actions from a local Pages build. Requires Python Playwright, Chrome and FFmpeg."""
from browser_smoke import browser_at
from pathlib import Path
import os
import subprocess
import tempfile

assets=Path('docs/assets')
def icons(browser):
    for n in [192,512]:
        page=browser.new_page(viewport={'width':n,'height':n})
        page.set_content('<style>body{margin:0}svg{width:100%;height:100%}</style>'+Path('web/favicon.svg').read_text())
        page.screenshot(path=assets/f'icon-{n}.png')
        page.close()

def poster(browser,url):
    page=browser.new_page(viewport={'width':1280,'height':640},reduced_motion='reduce')
    page.goto(url,wait_until='networkidle')
    page.wait_for_selector('.observer .pill.failed')
    # Compose the link preview from the live release badges, app identity and actual observations.
    page.evaluate("""() => {
      const root=document.querySelector('main')
      const hint=document.createElement('p')
      hint.textContent='Executable practice for humans and AI agents'
      const logo=root.querySelector('.brand')
      logo.appendChild(hint)
      const title=root.querySelector('h1')
      const rows=root.querySelector('.releases')
      root.replaceChildren(logo,title,rows)
    }""")
    page.add_style_tag(content="""
      main{max-width:1152px;margin:0 auto;padding-top:48px}
      .brand{font-size:41px;border-bottom:1px solid #cbc9c2;width:100%;padding-bottom:28px;gap:14px}
      .brand svg{width:53px;height:53px}.brand small{font-size:17px}
      .brand p{margin-left:auto;color:#424448;font-weight:480;letter-spacing:-.8px;font-size:26px}
      h1{font-size:100px;letter-spacing:-.045em;line-height:1.04;text-wrap:balance;margin:31px 0 35px}
      .release{display:grid;grid-template-columns:1fr auto;gap:13px;background:#fffefa;padding:20px 23px}
      .rel-name{font-size:23px}.toast{font-size:22px;padding:13px;grid-area:2 / 1 / 3 / 3;justify-content:center}
      .pill{font-size:19px}.toast .ic{width:23px;height:23px}
      .mobile-result{display:block;grid-area:3 / 1 / 4 / 3;color:#565854;font-size:20px}
      .mobile-result b{font-family:monospace;font-size:23px;color:#14161a}
    """)
    assert page.evaluate("document.querySelector('.releases').getBoundingClientRect().bottom")<638
    page.screenshot(path=assets/'social-preview.png')
    page.close()

def capture(browser,url,dir):
    page=browser.new_page(viewport={'width':1280,'height':870},reduced_motion='reduce')
    page.goto(url,wait_until='networkidle')
    page.wait_for_selector('.observer .pill.failed')
    page.evaluate("""() => {
      const cursor=document.createElement('div')
      cursor.style.cssText='position:fixed;pointer-events:none;z-index:9999;filter:drop-shadow(1px 2px 2px #0004)'
      cursor.innerHTML='<svg viewBox="0 0 24 30" width="25" height="30"><path d="M2 2L21 18H13L17 26L12 28L8 20L2 26Z" fill="#14161a" stroke="white" stroke-width="2"/></svg>'
      document.addEventListener('mousemove',e=>{
        const root=document.querySelector('dialog[open]')||document.body
        if(cursor.parentNode!==root)root.append(cursor)
        cursor.style.left=e.clientX+'px';cursor.style.top=e.clientY+'px'
      })
    }""")
    position=(950,595)
    page.mouse.move(*position)
    index=0
    def hold(count):
        nonlocal index
        shot=dir/f'frame-{index:03}.png'
        page.screenshot(path=shot)
        index+=1
        for _ in range(count-1):
            os.link(shot,dir/f'frame-{index:03}.png')
            index+=1
    def click(selector,travel,stay):
        nonlocal position
        button=page.locator(selector)
        button.wait_for()
        rect=button.bounding_box()
        x=rect['x']+rect['width']/2
        y=rect['y']+rect['height']/2
        for i in range(1,travel+1):
            k=i/travel
            k=k*k*(3-2*k)
            page.mouse.move(position[0]+(x-position[0])*k,position[1]+(y-position[1])*k)
            hold(1)
        page.mouse.click(x,y)
        page.mouse.move(x+2,y+2)
        position=(x+2,y+2)
        hold(stay)
    hold(12)
    click('#open-menu',7,9)
    click('#invite',5,16)
    assert page.locator('.observer .pill.failed').is_visible()
    click('[data-do=fixed-release]',6,16)
    assert page.locator('.observer .pill.passed').is_visible()
    click('#bulk',6,9)
    click('#invite',6,10)
    assert page.locator('.observer .pill.passed').is_visible()
    click('[data-do=regression]',5,12)
    assert 'import_csv' in page.locator('pre').inner_text()
    click('[data-do=guide]',6,12)
    click('[data-do=walkthrough]',5,12)
    click('[data-do=artifacts]',6,16)
    assert page.locator('.artifacts button').count()==4
    hold(180-index)
    assert index==180
    page.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=Path.cwd()) as tmp:
        folder=Path(tmp)
        with browser_at() as (browser,url):
            icons(browser)
            poster(browser,url)
            capture(browser,url,folder)
        subprocess.run(['ffmpeg','-v','error','-y','-framerate','6','-i',str(folder/'frame-%03d.png'),
            '-filter_complex','scale=1024:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
            '-loop','0',str(assets/'demo.gif')],check=True)
