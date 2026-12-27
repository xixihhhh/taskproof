import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { workspaceService } from './service.mjs'

export function createAdapter({ task, release, gradeEvidence }) {
  if (!['fixed-release','buggy-release','missing-evidence','rollback'].includes(release))
    throw new Error('Unknown workspace release')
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
    async reset({ role }) {
      await close()
      capture = undefined
      dir = mkdtempSync(join(tmpdir(),'taskproof-workspace-'))
      file = join(dir,'workspace.sqlite')
      toast = ''
      service = workspaceService(file,release,role)
      if (process.env.TASKPROOF_BROWSER==='chrome') {
        const {openFixture} = await import('../fixture-browser.mjs')
        browser=await openFixture(new URL('./app.html',import.meta.url),task.capture,
          type=>({toast:service.dispatch(type),rows:service.visibleRows()}))
      }
    },
    async act({ type, input }) {
      if (Object.keys(input ?? {}).length) throw new Error('This session fixes the actor and workspace')
      if (browser) ({toast,capture}=await browser.click(type))
      else toast = service.dispatch(type)
    },
    observe() {
      const reader = new DatabaseSync(file,{readOnly:true})
      try {
        reader.exec('BEGIN')
        const version = reader.prepare('SELECT revision FROM records WHERE tenant=? AND id=7')
        const facts = {
          toast, ...(capture ? {taskproof_capture:capture} : {}),
          saved: version.get('active').revision === 1,
          other_tenant_unchanged: version.get('peer').revision === 0,
          refreshed: !!reader.prepare('SELECT refreshed FROM session').get().refreshed,
          ...reader.prepare(`SELECT COUNT(*) AS visible_count,
            COUNT(*) FILTER(WHERE tenant!='active') AS foreign_rows_visible FROM screen`).get(),
          observedEvents: reader.prepare('SELECT seq,type FROM audit ORDER BY seq').all(),
        }
        if (release === 'missing-evidence') delete facts.observedEvents
        return facts
      } finally { reader.close() }
    },
    grade: gradeEvidence,
    close
  }
}
