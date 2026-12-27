import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { paymentService } from './service.mjs'

export function createAdapter({ task, release, gradeEvidence }) {
  if (!['fixed-release','buggy-release','missing-evidence','rollback'].includes(release))
    throw new Error('Unknown payment release')
  let dir, file, service, toast, browser, capture
  async function close() {
    try { await browser?.close() } finally {
      browser = undefined
      dispose()
    }
  }
  function dispose() {
    try { service?.close() }
    finally {
      service = undefined
      if (dir) rmSync(dir,{recursive:true,force:true})
      dir = undefined
    }
  }
  return {
    async reset({ amount_cents }) {
      await close()
      capture = undefined
      dir = mkdtempSync(join(tmpdir(),'taskproof-payment-'))
      file = join(dir,'payments.sqlite')
      toast = ''
      service = paymentService(file,release,amount_cents)
      if (process.env.TASKPROOF_BROWSER==='chrome') {
        const {openFixture} = await import('../fixture-browser.mjs')
        browser=await openFixture(new URL('./app.html',import.meta.url),task.capture,
          type=>({toast:service.deliver(type)}))
      }
    },
    async act({ type, input }) {
      if (Object.keys(input ?? {}).length) throw new Error('Order identity and amount belong to the host')
      if (browser) ({toast,capture}=await browser.click(type))
      else toast = service.deliver(type)
    },
    observe() {
      const reader = new DatabaseSync(file,{readOnly:true})
      try {
        reader.exec('BEGIN')
        const row = reader.prepare(`SELECT
          COALESCE(SUM(CASE WHEN cents > 0 THEN 1 ELSE -1 END),0) AS charge_count,
          COALESCE(SUM(cents),0) AS charged_cents,
          (SELECT COUNT(*) FROM deliveries) AS deliveries FROM ledger`).get()
        const observedEvents = reader.prepare('SELECT seq,type FROM audit ORDER BY seq').all()
        if (release === 'missing-evidence') delete row.charge_count
        return { ...row, toast, observedEvents, ...(capture ? {taskproof_capture:capture} : {}) }
      } finally { reader.close() }
    },
    grade: gradeEvidence,
    close
  }
}
