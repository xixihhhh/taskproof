// Each host controls its own storage namespace. An action never chooses a key.
export interface RecordStore {
  read(): string | null
  write(value: string): void
}
export function memoryStore(): RecordStore {
  let value: string | null = null
  return { read: () => value, write: v => { value = v } }
}
export function browserStore(name: string): RecordStore {
  const key = 'taskproof-v1:'+name
  return { read: () => localStorage.getItem(key), write: value => localStorage.setItem(key,value) }
}
