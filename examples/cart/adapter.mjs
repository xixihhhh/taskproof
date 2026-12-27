// The CLI injects the grader, so this file also works with a global install.
export function createAdapter({ release, gradeEvidence }) {
  if (!['fixed-release', 'buggy-release', 'missing-evidence', 'rollback'].includes(release))
    throw new Error('Unknown cart release')
  let saved
  const log = []
  function event(type) { log.push({ seq: log.length + 1, type }) }
  return {
    reset({ count = 0, checkout = false }) {
      saved = JSON.stringify({ count, checkout })
      log.length = 0
    },
    act({ type }) {
      const row = JSON.parse(saved)
      if (type === 'add') row.count++
      else if (type === 'set_two') row.count = 2
      else throw new Error('Unknown cart action')
      if (release === 'buggy-release') return // Acknowledge without persisting.
      if (release === 'rollback') {
        saved = JSON.stringify({ ...row, checkout: true })
        event('checkout.started')
        event('checkout.reverted')
      }
      saved = JSON.stringify(row)
      event('cart.saved')
    },
    observe() {
      const state = JSON.parse(saved)
      if (release === 'missing-evidence') delete state.checkout
      return { ...state, observedEvents: log.slice() }
    },
    grade: gradeEvidence
  }
}
