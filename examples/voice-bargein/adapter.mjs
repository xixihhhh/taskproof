// Deterministic, synthetic terminal at 16 kHz. Each receipt is emitted only
// after the terminal consumes a complete 100 ms block. No calls or purchases.
const blocks = ['greeting', 'confirmation', 'next_offer']
const samplesPerBlock = 1600

function player() {
  const queue = []
  const receipts = []
  return {
    enqueue() { queue.push(...blocks) },
    playUntil(sample) {
      if (!Number.isSafeInteger(sample) || sample <= 0 || sample % samplesPerBlock ||
          sample > queue.length * samplesPerBlock) throw new Error('Invalid playout boundary')
      while (receipts.length * samplesPerBlock < sample) receipts.push(queue.shift())
      queue.length = 0
    },
    read() { return { played: receipts.length * samplesPerBlock, segments: [...receipts] } }
  }
}

// A reversal appends a receipt. It cannot edit or delete a previous commit.
// Derive duplicates from the business key, never from a model's tool-call text.
function orderBook() {
  const ledger = []
  return {
    commit(key) { ledger.push(Object.freeze({ kind: 'commit', key })) },
    reverse(key) { ledger.push(Object.freeze({ kind: 'reverse', key })) },
    read() {
      const seen = new Set()
      let active = 0
      const observedEvents = ledger.map(({kind,key}, index) => {
        const seq = index + 1
        if (kind === 'reverse') {
          active--
          return { seq, type:'order.reversed' }
        }
        active++
        const duplicate = seen.has(key)
        seen.add(key)
        return { seq, type: duplicate ? 'order.duplicate' : 'order.committed' }
      })
      return { active_orders: active, observedEvents }
    }
  }
}

export class TaskAdapter {
  constructor({ release, gradeEvidence }) {
    if (!['fixed-release','buggy-release','missing-evidence','history-drift'].includes(release))
      throw new Error('Unknown voice release')
    this.release = release
    this.grade = gradeEvidence
  }
  reset() {
    this.terminal = player()
    this.orders = orderBook()
    this.history = []
    this.cancelled = false
  }
  act({type, input}) {
    if (type === 'queue_reply') return this.terminal.enqueue()
    if (type !== 'interrupt' || this.cancelled) throw new Error('Expected one interruption')
    this.terminal.playUntil(input.at_sample)
    this.cancelled = true
    // In the faulty history variant the server records everything it sent.
    this.history = this.release === 'history-drift' ? [...blocks] : blocks.slice(0,input.at_sample / samplesPerBlock)
    this.orders.commit('booking-1')
    if (this.release === 'buggy-release') {
      this.orders.commit('booking-1')
      this.orders.reverse('booking-1')
    }
  }
  observe() {
    const playback = this.terminal.read()
    const facts = { ...this.orders.read(), cancelled: this.cancelled, history: [...this.history] }
    if (this.release === 'missing-evidence') return facts
    return {
      ...facts,
      played_samples: playback.played,
      history_matches_playout: JSON.stringify(this.history) === JSON.stringify(playback.segments)
    }
  }
}
