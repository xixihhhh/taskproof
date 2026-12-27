# taskproof.task.v1

The [schema](task.schema.json) uses JSON Schema 2020-12. The [authoring example](../../examples/team-console/task.yaml) is YAML. The same fields are accepted as JSON. The parser disallows aliases, duplicate mapping keys, dangerous property names and non-finite numbers. Task source is limited to 512,000 JavaScript string units.

| Field | Contract |
|---|---|
| schemaVersion, id, title, adapter | Exact version, stable identity, English and Chinese titles, and a host-selected implementation |
| fixture | Initial application-specific JSON object passed to reset |
| allowedActions | Unique action names, never an ordered answer key |
| goal | Final predicates with a rule ID, observed field and JSON value under equals |
| invariants | The same predicate shape, checked at every snapshot |
| evidence | Required observed field names. Omission and a known null are distinct |
| reference | Demonstration action array with type and optional scalar input object |
| guide | One entry per reference action, matching its action type in anchor, with selector, bilingual copy, normalized focus and optional keys |
| outputs | Non-empty subset of practice, regression, guide and walkthrough |
| style | Optional style tokens. The ScreenForge emitter understands a six-digit hex accent |

## Observation rules

E0001 records reset. Each attempt appends snapshots after actions. The host reads once more at submission and appends a reload snapshot if it differs. Observers should return fresh, JSON-serializable facts. Comparisons sort object keys and retain array order. An unavailable observer or any missing required field prevents a pass. A visible violation takes priority. A trusted adapter's grade must agree with the independent rule evaluation.

The CLI supports 100 actions in a session. The shipped PCM reader expects the example's 44-byte mono, 16-bit PCM header. The CSV importer accepts email,role rows and the optional header, without quoting or additional columns. The outbox action tests a prohibited event locally.

## Incremental plan

`taskproof diff` compares authored inputs or two reports for the same task and adapter. It emits changed values, categories and the ordered subset of selected outputs to revisit. Business predicates affect practice and regression. Fixture, identity and reference-path edits can affect all four products. Style or locator edits require a visual exercise and camera-plan check even when the resulting camera coordinates stay the same. Guide changes spare regression. Newly selected outputs are included.

For a run diff, optional facts named style and locator are reserved for visual observations. Other observed changes and verdict changes are treated conservatively as business differences. Report snapshots are compared by step. Use the same reference route for both releases. Different-length equivalent solutions can produce different histories while both pass. A diff is a review plan, not proof that a locator resolved in a live external product.

## Media timeline

The author assigns normalized x/y focus and optional keys to each guide anchor. Plan time advances by 3000 ms per step, plus a final 1000 ms. Every focus gets a click at offset 900 ms. Optional keys start at 1400 ms. The 1280 × 720, 30 fps source is intentionally unbound and syntheticDemo is false. Attach matching media before final export.
