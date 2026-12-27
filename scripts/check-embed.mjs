import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const screens = process.argv[2]
if (screens) mkdirSync(screens,{recursive:true})
const temp = mkdtempSync(resolve('.test-embed-'))
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-mock-keychain','--disable-background-networking']})
try {
  const embed = readFileSync('docs/embed.html','utf8')
  const iframe = readFileSync('docs/iframe.html','utf8')
  assert.ok(Buffer.byteLength(embed)<24_000)
  assert.match(iframe,/sandbox="allow-scripts"/)
  assert.doesNotMatch(iframe,/allow-same-origin/)
  writeFileSync(join(temp,'embed.html'),embed)
  writeFileSync(join(temp,'host.html'),'<!doctype html><meta charset="utf-8"><style>body{margin:0}</style>'+
    iframe.replace('https://xixihhhh.github.io/taskproof/','./'))
  for (const width of [320,390,760]) {
    const context=await browser.newContext({viewport:{width,height:660},offline:true,locale:'en-US'})
    const page=await context.newPage()
    page.setDefaultTimeout(5000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('request',r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
    await page.goto(pathToFileURL(join(temp,'host.html')).href)
    const frame=page.frameLocator('iframe')
    const click = name =>frame.getByRole('button',{name,exact:true}).click()
    const fits = async()=>{
      const box=await frame.locator('body').evaluate(el=>[el.scrollWidth,el.scrollHeight])
      assert.ok(box[0]<=width && box[1]<=624, 'Overflow at '+width+'px: '+box)
    }
    const capture = async name => {
      await fits()
      if (screens) await page.screenshot({path:join(screens,name+'-'+width+'.png')})
    }
    await frame.getByText('One order, one charge').waitFor()
    await capture('start')
    for(const [i,outcome] of ['Fail','Pass'].entries()) {
      await click('Submit order  →')
      await frame.getByText('Order placed',{exact:false}).waitFor()
      await click('Retry webhook  →')
      await click('Inspect saved state  →')
      assert.match(await frame.locator('#rows').innerText(),i===0?/4980/:/2490/)
      await capture('inspect-'+i)
      await click('Unverified')
      assert.match(await frame.locator('#feedback').innerText(),/Try again/)
      await fits()
      await click(outcome)
      await frame.getByText('Evidence checked').waitFor()
      await capture('verdict-'+i)
      await click('Next case  →')
    }
    await click('中文')
    await click('提交订单  →')
    await click('重投 Webhook  →')
    await click('查看保存结果  →')
    await click('失败')
    await frame.getByText('证据核对完成').waitFor()
    await capture('zh')
    await click('重来')
    await frame.getByText('准备开始').waitFor()
    assert.equal(await frame.locator('#share').isVisible(),false)
    await page.goto(pathToFileURL(join(temp,'embed.html')).href)
    await page.locator('summary').click()
    const snippet=await page.locator('#snippet').inputValue()
    assert.match(snippet,/src="\.\/embed.html"/)
    assert.match(snippet,/sandbox="allow-scripts"/)
    assert.doesNotMatch(snippet,/file:|allow-same-origin/)
    assert.deepEqual(errors,[])
    const preview=await context.newPage()
    await preview.goto(pathToFileURL(resolve('docs/embed-preview.svg')).href)
    assert.equal(await preview.locator('script,foreignObject,image,a').count(),0)
    if (screens && width===760) await preview.locator('svg').screenshot({path:join(screens,'preview.png')})
    await context.close()
    console.log('Chrome',browser.version(),width+'px · offline sandbox, both verdicts, retry, language, reset and SVG passed')
  }
} finally { await browser.close(); rmSync(temp,{force:true,recursive:true}) }
