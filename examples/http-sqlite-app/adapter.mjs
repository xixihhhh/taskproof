import { DatabaseSync } from 'node:sqlite'
import { startApp } from './app.mjs'

// Choose transport on the host. Neither task YAML nor participants control
// browser options, the origin, database path, selectors or SQL.
export function createAdapter({ release, gradeEvidence }) {
  if (!['fixed-release','buggy-release','missing-evidence','rollback'].includes(release))
    throw new Error('Unknown basket release')
  let app, browser, context, page, revision, focus
  async function dispose() {
    try { await context?.close() }
    finally {
      context = page = undefined
      const previous = app
      app = undefined
      await previous?.close()
    }
  }
  async function openBrowser() {
    const { chromium } = await import('playwright-core')
    browser ??= await chromium.launch({ channel:'chrome', headless:true,
      args:['--use-mock-keychain','--disable-background-networking','--no-first-run'] })
    context = await browser.newContext({ serviceWorkers:'block', acceptDownloads:false,
      viewport:process.env.TASKPROOF_VIEWPORT === 'mobile' ? { width:390,height:844 } : { width:1440,height:900 } })
    context.setDefaultTimeout(5000)
    await context.route('**/*',route => {
      const url = route.request().url()
      return url === app.url || url === app.url+'add' ? route.continue() : route.abort()
    })
    page = await context.newPage()
    page.on('popup',popup => void popup.close())
    await page.goto(app.url)
    await page.getByTestId('add').waitFor()
  }
  function read() {
    // No access to the application's writer. Every sample opens the saved file.
    const reader = new DatabaseSync(app.database,{readOnly:true})
    try {
      reader.exec('BEGIN')
      const row = reader.prepare('SELECT count, checkout, revision FROM cart').get()
      const observedEvents = reader.prepare('SELECT seq, type FROM audit ORDER BY seq').all()
      if (row.revision !== revision) return { observedEvents }
      const facts = { count:row.count, checkout:!!row.checkout, revision:row.revision, observedEvents }
      if (page && focus) {
        const { width, height } = page.viewportSize()
        facts.taskproof_capture = { width, height, focus }
      }
      if (release === 'missing-evidence') delete facts.checkout
      return facts
    } finally { reader.close() }
  }
  return {
    async reset() {
      await dispose()
      app = await startApp(release)
      revision = 0
      focus = undefined
      if (process.env.TASKPROOF_BROWSER === 'chrome') await openBrowser()
      const initial = read()
      if (initial.count !== 0 || initial.checkout || initial.observedEvents.length) throw new Error('Basket was not reset')
    },
    async act({type}) {
      if (type !== 'add') throw new Error('Only add is available')
      const expected = revision + 1
      if (page) {
        const button = page.getByTestId('add')
        const box = await button.boundingBox()
        const { width, height } = page.viewportSize()
        focus = box ? [(box.x+box.width/2)/width, (box.y+box.height/2)/height] : undefined
        await button.click()
        await page.waitForFunction(n => document.querySelector('output').dataset.revision === String(n),expected)
        if (await page.getByTestId('saved').textContent() !== 'Added one item') throw new Error('No receipt')
      } else {
        const response = await fetch(app.url+'add',{method:'POST', redirect:'error', signal:AbortSignal.timeout(5000)})
        if (!response.ok || (await response.json()).revision !== expected) throw new Error('No commit receipt')
      }
      revision = expected
    },
    async beforeGrade() {
      if (page) {
        await page.reload()
        await page.getByTestId('add').waitFor()
      }
    },
    observe: read,
    grade: gradeEvidence,
    async close() {
      try { await dispose() }
      finally { await browser?.close() }
    }
  }
}
