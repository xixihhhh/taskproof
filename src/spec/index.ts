import { Ajv2020 } from 'ajv/dist/2020.js'
import { parse } from 'yaml'
import schema from './task.schema.json' with { type: 'json' }
import type { Task } from './types.js'
export type * from './types.js'
export { schema }

const validator = new Ajv2020({ allErrors: true, allowUnionTypes: true, ownProperties: true }).compile<Task>(schema)
export function validateTask(value: unknown): Task {
  if (!validator(value)) {
    throw new Error('Invalid task: ' + validator.errors?.slice(0, 5).map(e => e.instancePath+' '+e.message).join(', '))
  }
  const { goal, invariants, evidence, allowedActions, reference, guide } = value
  const rules = [...goal, ...invariants]
  if (new Set(rules.map(x => x.id)).size !== rules.length) throw new Error('Duplicate rule id')
  for (const rule of rules) {
    if (!evidence.includes(rule.field)) throw new Error('Undeclared evidence: '+rule.field)
  }
  if (guide.length !== reference.length) throw new Error('Expected a guide anchor for each reference action')
  reference.forEach((a,i) => {
    if (!allowedActions.includes(a.type) || guide[i]!.anchor !== a.type)
      throw new Error('Invalid guide or reference action at step '+(i+1))
  })
  return structuredClone(value)
}

export function parseTask(source: string): Task {
  if (source.length > 512_000) throw new Error('Task exceeds 512 KB')
  const document: unknown = parse(source, { maxAliasCount: 0, uniqueKeys: true })
  // Keep fixtures and evidence portable to non-YAML runtimes.
  JSON.stringify(document, (key, value) => {
    if (['__proto__', 'prototype', 'constructor'].includes(key) ||
        (typeof value === 'number' && !Number.isFinite(value))) throw new Error('Unsupported task value')
    return value
  })
  return validateTask(document)
}
