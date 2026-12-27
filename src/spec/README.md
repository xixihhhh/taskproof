# taskproof.task.v1

The [schema](task.schema.json) uses JSON Schema 2020-12. The [authoring example](../../examples/team-console/task.yaml) is YAML. The same fields are accepted as JSON. The parser disallows aliases, duplicate mapping keys, dangerous property names and non-finite numbers. Task source is limited to 512,000 JavaScript string units.

## Regression only

The minimum task below works with the [cart adapter](../../examples/cart/adapter.mjs). Omitting `outputs` selects `[regression]`. You can specify an empty invariant list if there are only final rules.

```yaml
goal: [{ id: quantity, field: count, equals: 2 }]
invariants: [{ id: no_checkout, events: [checkout.started] }]
evidence: [count]
reference: [{ type: add }, { type: add }]
```

The parser fills in version v1, ID `regression`, titles equal to the ID, adapter label `external`, an empty fixture and an empty guide. It derives unique allowed action names from the reference. Supply explicit labels to distinguish tasks or add alternate routes. The adapter label never loads executable code. Any output beyond regression requires the full metadata and aligned bilingual guide.

| Field | Contract |
|---|---|
| schemaVersion, id, title, adapter | Exact version, stable identity, English and Chinese titles, and a host-selected implementation |
| fixture | Initial application-specific JSON object passed to reset |
| allowedActions | Unique action names, never an ordered answer key |
| goal | Final predicates with a rule ID, observed field and JSON value under equals |
| invariants | State predicates at each read or rules with an ID and a nonempty array of prohibited event names in `events` |
| evidence | Required observed field names. Omission and a known null are distinct |
| reference | Demonstration action array with type and optional scalar input object |
| guide | One entry per reference action, matching its action type in anchor, with selector, bilingual copy, normalized focus and optional keys |
| outputs | Non-empty subset of practice, regression, guide and walkthrough |
| capture | Optional source width, height and normalized masks for the recording. See the media timeline below. |
| style | Optional style tokens. The ScreenForge emitter understands a six-digit hex accent |

## Observation rules

E0001 records reset. Each attempt appends snapshots after actions. The host reads once more at submission and appends a reload snapshot if it differs. Observers should return fresh, JSON-serializable facts. Comparisons sort object keys and retain array order. An unavailable observer or any missing required field prevents a pass. A visible violation takes priority. A trusted adapter's grade must agree with the independent rule evaluation.

For an event invariant, return the entire ordered log as the reserved `observedEvents` property on each `observe()` result. This array is separate from the ordinary `evidence` field names. Use `[]` when the observer can prove the stream is empty. Omit it when the observer is unavailable. Each item has exactly two keys, `seq` (consecutive integers starting at 1) and `type` (a task identifier). The session copies each log to the corresponding evidence entry and compares its prefix at every read. Sequence gaps, rewrites and truncation count as missing evidence.

For example, `{id: never_admin, events: [role.admin]}` fails on `[{seq: 1, type: role.admin}, {seq: 2, type: role.viewer}]` even if the current role is viewer. A repeated receipt is reported once at its first evidence ID. An observed violation remains a failure if a later log disappears. The observer must be able to read the original business events. Snapshot-only applications cannot prove what happened between samples.

The CLI supports 100 actions in a session. The shipped PCM reader expects the example's 44-byte mono, 16-bit PCM header. The CSV importer accepts email,role rows and the optional header, without quoting or additional columns. The outbox action tests a prohibited event locally.

## Incremental plan

`taskproof diff` compares authored inputs or two reports for the same task and adapter. It emits changed values, categories and the ordered subset of selected outputs to revisit. Business predicates affect practice, regression and walkthrough captions. Rebuild any opt-in embeds when their source run changes. Fixture, identity and reference-path edits can affect all four products. Style or locator edits require a visual exercise and camera-plan check even when the resulting camera coordinates stay the same. Guide changes spare regression. Newly selected outputs are included.

For a run diff, optional facts named style and locator are reserved for visual observations. Other observed changes and verdict changes are treated conservatively as business differences. Report snapshots are compared by step. Use the same reference route for both releases. Different-length equivalent solutions can produce different histories while both pass. A diff is a review plan, not proof that a locator resolved in a live external product.

## Media timeline

`taskproof build --walkthrough` can emit a project from a minimal regression task. `walkthrough(task, report)` uses the observed history. Calling `walkthrough(task)` without a run creates a guide-only plan. The SDK accepts `compile(task, adapter, dir, release, {embed: true, walkthrough: true, actions})` or the original renderer callback.

Each attempted action gets a click at 900 ms. Named shortcuts start at 1400 ms. Reload and reset receipts can create shots without claiming a click. Shots last at least three seconds and expand for up to four comparison captions, with a final one-second hold. Unverified evidence is marked separately. Positions use `taskproof_capture` on an observation first, then the matching guide focus, previous focus or frame center. An optional measured observation can look like this.

```json
{"count":2,"taskproof_capture":{"width":1280,"height":720,"focus":[0.72,0.56]}}
```

Use one consistent frame size in a recording. Author source rectangles as fractions of the full uncropped video, independent of zoom. Every rectangle must fit inside the source. TaskProof emits opaque, full-duration `redactionMasks` before the spring camera crop. Check the mask edges on your own footage. The example browser driver verifies the marked synthetic elements fit their declared masks.

```yaml
capture:
  width: 1280
  height: 720
  masks:
    - { field: customer_email, x: 0.12, y: 0.21, width: 0.38, height: 0.08 }
```

The source defaults to 1280 × 720 at 30 fps. `syntheticDemo` stays false and there is no video path. Attach matching media before rendering. The timeline uses editorial timing, independent of real execution speed.

## Publishing

The card presents up to four selected comparisons with their evidence IDs. Only limited scalar values and reviewed example messages are shown. Raw observation objects and action inputs stay out of the embed. Masked field names and sensitive identifiers suppress values. Always review titles, field names, event names, counts and screenshots. These filters cannot infer every organization's private data. Publish only the reviewed card and preview. Keep the raw regression report local.
