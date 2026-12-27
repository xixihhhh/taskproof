export type Scalar = string | boolean | number | null
export type Json = Scalar | Json[] | { [key: string]: Json }
export type Fields = Record<string, Json>
export type Text = { en: string; zh: string }
export type Action = { type: string; input?: Record<string, Scalar> }
export type Check = { id: string; field: string; equals: Json }
export type EventInvariant = { id: string; events: string[]; field?: never; equals?: never }
export type Step = { anchor: string; selector: string; copy: Text; focus: [number, number]; keys?: string[] }
export type Output = 'practice' | 'regression' | 'guide' | 'walkthrough'

export type SourceMask = { field: string; x: number; y: number; width: number; height: number }
export type Capture = { width: number; height: number; masks: SourceMask[] }

export type Task = {
  schemaVersion: 'taskproof.task.v1'
  id: string
  title: Text
  adapter: string
  fixture: Fields
  allowedActions: string[]
  goal: Check[]
  invariants: (Check | EventInvariant)[]
  evidence: string[]
  reference: Action[]
  guide: Step[]
  outputs: Output[]
  style?: Record<string, Scalar>
  capture?: Capture
}

/** Regression-only authors can omit host metadata and tutorial fields. */
export type TaskSource = Pick<Task,'goal'|'invariants'|'evidence'|'reference'> & Partial<Task>
