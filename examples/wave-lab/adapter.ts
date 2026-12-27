import { WaveLab, inspect } from './wave.js'
import { gradeEvidence, type TaskAdapter } from '../../src/core/runtime.js'
import { memoryStore, type RecordStore } from '../../src/core/store.js'

export function waveAdapter(store: RecordStore = memoryStore()) {
  let editor: WaveLab
  function save() {
    const file = btoa(String.fromCharCode(...editor.render()))
    store.write(JSON.stringify({ start: editor.from, file }))
  }
  function read() {
    const { start, file } = JSON.parse(store.read() ?? '{}')
    return { start, bytes: Uint8Array.from(atob(file), c=>c.charCodeAt(0)) }
  }
  const adapter: TaskAdapter = {
    reset({sampleRate,frames}) {
      editor = new WaveLab(Number(sampleRate),Number(frames))
      save()
    },
    act({type,input={}}) {
      switch (type) {
        case 'trim': editor.trim(Number(input.from),Number(input.to)); break
        case 'mute': editor.muted=true; break
        case 'export': save(); break
        case 'quick_export':
          editor.trim(Number(input.from),Number(input.to))
          editor.muted = input.muted===true
          save()
          break
        default: throw new Error('Unknown editor action')
      }
    },
    observe() {
      const {start,bytes}=read()
      const source_intact = editor.source.every((s,i)=>s===editor.original[i])
      return { ...inspect(bytes), start, source_intact }
    },
    grade: gradeEvidence
  }
  return { adapter, read, get editor() { return editor } }
}
