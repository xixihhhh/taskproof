import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

// Optional host-side Chrome driver for the two synthetic ledger fixtures.
// No HTTP listener, external network, persistent browser profile or production credentials.
export async function openFixture(file, capture, perform) {
  const viewport = { width:1280, height:720 }
  if (capture?.width !== viewport.width || capture?.height !== viewport.height)
    throw new Error('Use the 1280 × 720 capture layout for this fixture')
  const browser = await chromium.launch({channel:'chrome',headless:true,
    args:['--use-mock-keychain','--disable-background-networking','--no-first-run']})
  try {
    const page = await browser.newPage({viewport,offline:true,acceptDownloads:false,serviceWorkers:'block'})
    page.setDefaultTimeout(4000)
    let armed
    await page.exposeFunction('perform',type=>{
      if (!armed || type!==armed) throw new Error('No matching host action')
      armed=undefined
      return perform(type)
    })
    await page.setContent(readFileSync(file,'utf8'))
    await page.evaluate(()=>{
      const receipt=document.querySelector('output')
      for (const control of document.querySelectorAll('button[data-action]')) {
        control.onclick=async()=>{
          try {
            const {toast,rows}=await window.perform(control.dataset.action)
            if (rows) {
              document.querySelector('#records').replaceChildren(...rows.map(row=>{
                const line=document.createElement('p')
                line.textContent=row.tenant+' / record '+row.id+' / revision '+row.revision
                return line
              }))
            }
            receipt.textContent=toast
            receipt.dataset.state='complete'
          } catch { receipt.dataset.state='error' }
        }
      }
    })
    const checkMasks=async()=>{
      const boxes=await page.locator('[data-private]').evaluateAll(elements=>elements.map(el=>({
        field:el.dataset.private, box:el.getBoundingClientRect().toJSON()
      })))
      for (const {field,box} of boxes) {
        const m=capture.masks.find(m=>m.field===field)
        if (!m || box.left<m.x*viewport.width || box.top<m.y*viewport.height ||
            box.right>(m.x+m.width)*viewport.width || box.bottom>(m.y+m.height)*viewport.height)
          throw new Error('Review the source mask for '+field)
      }
    }
    await checkMasks()
    return {
      async click(type) {
        if (!/^[a-z_]+$/.test(type)) throw new Error('Invalid control')
        const button=page.locator('button[data-action="'+type+'"]')
        const box=await button.boundingBox()
        if (!box) throw new Error('Control unavailable')
        const focus=[(box.x+box.width/2)/viewport.width,(box.y+box.height/2)/viewport.height]
        await page.locator('output').evaluate(el=>{el.dataset.state='waiting'})
        armed=type
        await button.click()
        await page.waitForFunction(()=>document.querySelector('output').dataset.state!=='waiting')
        const receipt=page.locator('output')
        if (await receipt.getAttribute('data-state')!=='complete') throw new Error('Application rejected the action')
        await checkMasks()
        return { toast:await receipt.textContent(), capture:{...viewport,focus} }
      },
      close:()=>browser.close()
    }
  } catch (err) { await browser.close(); throw err }
}
