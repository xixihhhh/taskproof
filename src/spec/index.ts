import { Ajv2020 } from 'ajv/dist/2020.js'
import { parse } from 'yaml'
import taskSchema from './task.schema.json' with { type: 'json' }
import type { Action, Task, TaskSource } from './types.js'
export type * from './types.js'
// Re-export the value so TypeScript emits a structural declaration. A bare
// JSON re-export loses its import attribute in .d.ts and breaks NodeNext users.
export const schema = taskSchema

const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true, ownProperties: true })
const validator = ajv.compile<TaskSource>(schema)
const actionList = ajv.compile<Action[]>({
  type:'array',maxItems:100,items:{$ref:schema.$id+'#/$defs/action'}
})

export function validateActions(value: unknown): Action[] {
  if (!actionList(value) || value.some(action =>
    Object.keys(action.input ?? {}).some(key => ['constructor','prototype','__proto__'].includes(key))))
    throw new Error('Expected a JSON action array with scalar inputs')
  return structuredClone(value)
}

export function validateTask(value: unknown): Task {
  if (!validator(value)) {
    throw new Error('Invalid task: ' + validator.errors?.slice(0, 5).map(e => e.instancePath+' '+e.message).join(', '))
  }
  for (const mask of value.capture?.masks ?? []) {
    if (mask.x + mask.width > 1 + 1e-12 || mask.y + mask.height > 1 + 1e-12)
      throw new Error('A capture mask must fit inside the source frame')
  }
  const { goal, invariants, evidence, reference, guide = [], id = 'regression' } = value
  const allowedActions = value.allowedActions ?? [...new Set(reference.map(a => a.type))]
  const rules = [...goal, ...invariants]
  if (new Set(rules.map(x => x.id)).size !== rules.length) throw new Error('Duplicate rule id')
  for (const rule of rules) {
    if (!('events' in rule) && !evidence.includes(rule.field)) throw new Error('Undeclared evidence: '+rule.field)
  }
  if (guide.length && guide.length !== reference.length) throw new Error('Expected a guide anchor for each reference action')
  reference.forEach((a,i) => {
    if (!allowedActions.includes(a.type) || (guide.length && guide[i]!.anchor !== a.type))
      throw new Error('Invalid guide or reference action at step '+(i+1))
  })
  return structuredClone<Task>({
    ...value, id, allowedActions, guide, schemaVersion: 'taskproof.task.v1',
    title: value.title ?? { en: id, zh: id }, adapter: value.adapter ?? 'external',
    fixture: value.fixture ?? {}, outputs: value.outputs ?? ['regression']
  })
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
