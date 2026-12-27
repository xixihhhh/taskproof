import type { Action, Fields } from '../../src/spec/types.js'
import type { RecordStore } from '../../src/core/store.js'

export type Release = 'fixed-release' | 'buggy-release'
type Role = 'viewer' | 'editor' | 'admin'
type Member = { email: string; role: Role }
type Team = { members: Member[]; outbox: string[] }
const roles: Role[] = ['viewer','editor','admin']
function member(email: unknown, role: unknown): Member {
  if (typeof email !== 'string' || !/^[\w.+-]{1,64}@[\w.-]{1,64}$/.test(email) ||
      !roles.includes(role as Role)) throw new Error('Expected an email and a valid role')
  return {email: email.toLowerCase(), role: role as Role}
}
export class TeamConsole {
  #store: RecordStore
  #release: Release
  #initial: Member[] = []
  #target = ''
  #menu = false
  toast: Member | null = null
  constructor(store: RecordStore, release: Release) {
    this.#store = store
    this.#release = release
  }
  reset(fixture: Fields) {
    if (!Array.isArray(fixture.members) || !fixture.members.length) throw new Error('Missing members')
    this.#initial = (fixture.members as Member[]).map(m=>member(m.email,m.role))
    this.#target = member(fixture.target,'viewer').email
    if (this.#initial.some(m=>m.email === this.#target)) throw new Error('Member already present')
    this.#store.write(JSON.stringify({ members: this.#initial, outbox: [] }))
    this.#menu = false
    this.toast = null
  }
  reload(): Team {
    const record = this.#store.read()
    if (!record) throw new Error('No saved workspace')
    return JSON.parse(record)
  }
  act({type, input={}}: Action) {
    const state = this.reload()
    let additions: Member[] = []
    switch(type) {
      case 'open_menu':
        this.#menu = true
        return
      case 'invite':
        if (!this.#menu) throw new Error('Open the invitation menu first')
        additions = [member(input.email,input.role)]
        break
      case 'import_csv': {
        if (typeof input.csv !== 'string' || input.csv.length>2048) throw new Error('Expected a small CSV')
        const lines = input.csv.trim().split(/\r?\n/)
        if (lines[0]?.trim() === 'email,role') lines.shift()
        if (!lines.length) throw new Error('Empty CSV')
        additions = lines.map(line => {
          const cells = line.split(',').map(x=>x.trim())
          if (cells.length !== 2) throw new Error('Expected email,role')
          return member(cells[0],cells[1])
        })
        break
      }
      case 'queue_delivery':
        // The sandbox outbox records a forbidden intent. There is no mail transport.
        state.outbox.push(this.#target)
        break
      case 'change_owner': state.members[0]!.role = 'viewer'; break
      case 'restore_owner': state.members[0]!.role = this.#initial[0]!.role; break
      default: throw new Error('Unknown team action')
    }
    for (const item of additions) {
      // A deliberately faulty release writes the wrong role. The UI uses the request.
      const stored = this.#release === 'buggy-release' && item.role === 'viewer' ? 'admin' : item.role
      if (state.members.some(m=>m.email===item.email)) throw new Error('Duplicate email')
      state.members.push({email: item.email, role: stored})
    }
    this.#store.write(JSON.stringify(state))
    if (additions.length) {
      this.toast = additions[0]!
      this.#menu = false
    }
  }
  observe(): Fields {
    const state = this.reload()
    const matches = state.members.filter(m=>m.email===this.#target)
    return {
      role_after_reload: matches[0]?.role ?? null,
      member_count: matches.length,
      existing_roles: Object.fromEntries(this.#initial.map(m=>[m.email,state.members.find(s=>s.email===m.email)?.role ?? null])),
      unexpected_members: state.members.map(m=>m.email).filter(email=>email!==this.#target && !this.#initial.some(m=>m.email===email)),
      delivery_log: state.outbox
    }
  }
}
