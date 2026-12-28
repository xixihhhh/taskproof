# TaskProof

**Two green toasts. Only one passes.** Invite a viewer in two releases of a real local team console. Both say it worked. One stores an administrator.

[Try the lab](https://xixihhhh.github.io/taskproof/) · [简体中文](README.zh-CN.md) · [Task schema](src/spec/task.schema.json) · [Adapter SDK](#bring-your-own-app) · [Agent Skill](skills/taskproof/SKILL.md) · [Release](https://github.com/xixihhhh/taskproof/releases/tag/v0.3.0)

[![CI](https://github.com/xixihhhh/taskproof/actions/workflows/ci.yml/badge.svg)](https://github.com/xixihhhh/taskproof/actions/workflows/ci.yml)
[![Security](https://github.com/xixihhhh/taskproof/actions/workflows/security.yml/badge.svg)](https://github.com/xixihhhh/taskproof/actions/workflows/security.yml)

**Try the interactive card without installing** · [English](https://xixihhhh.github.io/taskproof/embed.html#en) · [中文](https://xixihhhh.github.io/taskproof/embed.html#zh). The card replays preset cases only. To verify a real project, connect a [state adapter](#bring-your-own-app).

[![Open the payment challenge. One charge was expected, two were recorded.](docs/embed-preview.svg)](https://xixihhhh.github.io/taskproof/embed.html#en)

## Install and build

> [!WARNING]
> Do not run <code>npx <strong>taskproof</strong></code> or <code>pip install <strong>taskproof</strong></code>. The bare name on npm and PyPI belongs to third-party projects.

Use `brew install xixihhhh/tap/taskproof` or install the GitHub Release archive with Node.js 22.15+ or 24 LTS.

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz
taskproof --version
```

## Embed the challenge

[Try both payment cases](https://xixihhhh.github.io/taskproof/embed.html#en). Submit an order, retry the same webhook and decide whether the saved ledger supports the confirmation. This self-contained exercise replays recorded evidence. It has no payment connection.

```sh
taskproof build --embed --walkthrough --out lab
```

Publish `lab/embed.html` and `lab/embed-preview.svg`. Keep raw regression reports and fixtures private. Copy the snippet printed by the command, use `lab/iframe.html` or open the hosted card's **Embed this exercise** panel. For a README use a normal linked image. Replace the example URL with your own hosted file.

```html
<iframe src="https://xixihhhh.github.io/taskproof/embed.html#en" title="One order, one charge"
  width="100%" height="624" sandbox="allow-scripts" loading="lazy"
  referrerpolicy="no-referrer" style="border:0"></iframe>
```

```md
[![Try this exercise](embed-preview.svg)](https://xixihhhh.github.io/taskproof/embed.html#en)
```

The default Team Console build includes a second, faulty case. An explicit release, user-selected task or external adapter produces only the requested run. The preview shows the first observed result. The grade and answers live inside the card, so use it for practice and keep authoritative evaluation on the host.

## Build from a real adapter

From a checkout or extracted release, run the two [payment](examples/payment-idempotency/) and [workspace isolation](examples/rbac-tenant-isolation/) templates. Each faulty build deliberately exits 1 **after** writing its files.

```sh
taskproof build examples/payment-idempotency/task.yaml \
  --adapter examples/payment-idempotency/adapter.mjs \
  --release buggy-release --embed --walkthrough --out payment

taskproof build examples/rbac-tenant-isolation/task.yaml \
  --adapter examples/rbac-tenant-isolation/adapter.mjs \
  --release buggy-release --embed --walkthrough --out workspaces
```

For each adapter, `fixed-release` should pass, `missing-evidence` returns 2, and `rollback` catches a transient violation even when the balance or workspace was restored. A new read-only SQLite connection checks each committed snapshot and the ordered event log. No commercial payment or tenant system is contacted.

`--walkthrough` emits `solution.sforge.json` for [ScreenForge 0.3+](https://github.com/xixihhhh/screenforge) even for regression-only tasks. The compiler reads actual actions and evidence IDs from the run. Pass `--actions path.json` for an alternate route. Failure shots use a tighter spring zoom, captions compare expected and observed values, and `capture.masks` cover source regions before zoom. [See the media contract](src/spec/README.md#media-timeline). Attach your own matching video. Always review mask coverage and public files before publishing.

In a checkout with Chrome and development dependencies installed, prefix the builds with `TASKPROOF_BROWSER=chrome` to click real controls, measure their centers, check configured source masks against marked fields and read the rendered receipt. Without it, the two adapters drive the same SQLite services directly and use authored guide positions.

[![30 seconds in the real lab. Inspect a wrong role, switch releases, import CSV and open the four outputs.](docs/assets/demo.gif)](https://xixihhhh.github.io/taskproof/)

TaskProof uses one reviewable [task.yaml](examples/team-console/task.yaml) for a human exercise, an agent evaluation, a regression test and the guide that explains it. **The reference route is just one demonstration.** Both the menu and a one-step CSV import earn the same pass. Restoring an administrator after briefly demoting them still fails an invariant.

## Try it in 30 seconds

Open the [browser lab](https://xixihhhh.github.io/taskproof/). Click **Fixed release**, then **Import CSV** and **Import members**. Compare it with **Buggy release**. **Omit role evidence** shows the third verdict. Switch the task selector to **trim.silent** to edit and download a real PCM WAV.

Run all eight built-in cases without a model, API key or checkout. Use Node.js 22.15+ or 24 LTS. First installation requires network access.

```sh
npx -y --package https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz taskproof demo
```

The demo checks its expected failures. A normal test against the faulty release exits 1 and explains the discrepancy.

```text
role_after_reload: expected "viewer", got "admin" (step 2, E0003)
```

## Build the examples

```sh
taskproof init
taskproof test task.yaml
taskproof build task.yaml --out lab
taskproof diff buggy-release fixed-release
taskproof explain lab/regression.json
```

| Output | Open it |
|---|---|
| Resettable exercise | Double-click `lab/practice.html`. The script, styles and task travel together. |
| Regression evidence | Read `regression.json`, `regression.junit.xml` or `regression.md`. The JSON includes the reset snapshot and observations after every action. |
| Human guide | Compare `guide.en.md` and `guide.zh-CN.md`. Each step has an action anchor. |
| Walkthrough | Import `solution.sforge.json` into [ScreenForge](https://github.com/xixihhhh/screenforge). Supply your own 1280 × 720 recording at 30 fps on the planned timeline. |

The plan contains camera targets, click times and keyboard cues. It contains no captured video. With a matching recording, use `screenforge render lab/solution.sforge.json --input capture.mp4 -o solution.mp4 --res 1080p --fps 30`.

## Reproduce the edge cases

From a checkout after installing the CLI, use the supplied [actions](examples/team-console/bulk.json) or your own JSON array.

```sh
taskproof test examples/team-console/task.yaml --actions examples/team-console/bulk.json
taskproof test --release buggy-release --json
taskproof test --missing-evidence role_after_reload
taskproof test --actions examples/team-console/side-effect.json
taskproof build --example wave-lab --out audio
taskproof build --example preview --out audible
taskproof diff examples/wave-lab/task.yaml examples/wave-lab/preview.yaml
```

**Wave Lab** uses a separate [PCM editor](examples/wave-lab/wave.ts) and a [small adapter](examples/wave-lab/adapter.ts). It generates an offline one-second calibration clip, keeps frames 2000–5999 and reads the exported mono 16-bit WAV. The silent variant has 4000 frames at 8000 Hz, peak 0. The audible variant retains peak 12000. Both also support a one-step edit. Find the file at `audio/result.wav`.

| CLI outcome | Meaning |
|---|---|
| 0 · passed | All required snapshots are present, final predicates match and every invariant held. |
| 1 · failed | An observed value contradicts a rule. A proven violation takes precedence over a missing field. |
| 2 · unverified | Evidence is incomplete or graders disagree, with no proven violation. JUnit records an error. |
| 3 · invalid input | Fix the definition, argument, action or environment and rerun. |

These exit codes apply to `test` and `build`. A build writes the selected evidence even for a failed grade. Use a fresh output directory per run. `diff` accepts two YAML/JSON tasks, two saved report JSONs or the built-in release names. It returns the affected fields, classes and rebuild list. It does not execute builds itself.

## Bring your own app

From a checkout with the CLI installed, run the [cart module](examples/cart/adapter.mjs). In a source build, substitute `node dist/src/cli/index.js` for `taskproof` after `npm ci && npm run build`.

```sh
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --release buggy-release
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --missing-evidence checkout
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --release rollback --json
taskproof adapter-check examples/cart/task.yaml --adapter examples/cart/adapter.mjs --repeat 20
taskproof build examples/cart/task.yaml --adapter examples/cart/adapter.mjs --out basket
taskproof mcp examples/cart/task.yaml --adapter examples/cart/adapter.mjs
```

The first four commands return **passed (0), failed (1), unverified (2), failed (1)**. In the last case the cart still holds two items and checkout is off. Open evidence `E0002` to see the checkout that started and reversed inside one action.

For a regression, these four fields are enough. Save this as `two.yaml` and run it with the same cart module. The default output is `[regression]`. The host derives allowed actions from the reference unless you provide an explicit vocabulary.

```yaml
goal: [{id: quantity, field: count, equals: 2}]
invariants: [{id: no_checkout, events: [checkout.started]}]
evidence: [count]
reference: [{type: add}, {type: add}]
```

An adapter exports `createAdapter({task, release, gradeEvidence})`, or a named `TaskAdapter` object or class. The CLI runs a reviewed local `.mjs` file in its own child process. Paths must be relative to the working directory, without links, URL schemes or parent traversal. YAML and MCP messages cannot select modules. **Only use code you trust.** The process runs with local privileges.

| Hook | Responsibility |
|---|---|
| `reset(fixture)` | Start a fresh test tenant and confirm its initial state. |
| `act({type, input})` | Perform the allowed action and wait for a commit receipt. |
| `observe()` | Read persisted fields and, for event rules, the complete `observedEvents` log since reset. |
| `grade(task, history)` | Use the injected `gradeEvidence` or match its verdict and findings. |
| Optional `beforeGrade()`, `close()` | Reload or wait for writes before the last read, then release resources on success or failure. |

All hooks may be asynchronous. The CLI allows 15 seconds per operation and 30 seconds for cleanup. In the SDK, use `loadAdapter(file, task, release)`, `new Session(task, adapter)`, `replay` or `compile`. Close a directly loaded adapter in `finally`. A custom practice page needs an SDK renderer. CLI builds reject unsupported practice output before loading the module. Explicit `--embed` or `--walkthrough` builds omit the external practice page while keeping the portable outputs.

`adapter-check` runs five controls on separate instances and checks deterministic resets within each. The reference must pass. Suppressing writes, restoring the initial snapshot at submission, and omitting the final step must fail. Hiding the first evidence field must yield unverified. It exits 0 only when all checks agree. These are host-injected controls. For an optional final step or other valid shortcuts, define your own cases with `runAdapterConformance`.

### Observe a real write or a simulated interruption

| Example | What to verify |
|---|---|
| [HTTP + SQLite](examples/http-sqlite-app/) | A local page always reports success. Use HTTP or real Chrome. A separate read-only SQLite connection checks the cart and a trigger records transient checkout. |
| [Voice interruption](examples/voice-bargein/) | Compare the simulated terminal cursor, saved history and independent order ledger. The faulty version submits twice, then reverses one order. |

### Protocol

- [JSON Schema 2020-12](src/spec/task.schema.json) defines `taskproof.task.v1`. Guide, practice and walkthrough outputs declared in YAML require bilingual steps and matching anchors. The `--walkthrough` flag also supports minimal regression files.
- Snapshot rules compare observed JSON values. Goals apply on submission. Invariants and required fields apply at each read. Use null for a known absent value.
- `events: [role.admin]` forbids that event anywhere in the attempt. Return `observedEvents: [{seq: 1, type: 'role.admin'}, {seq: 2, type: 'role.viewer'}]` from `observe()`. Start with an explicit empty array. Missing, rewritten, truncated or gapped logs prevent a pass. A recorded violation takes priority. See the [format notes](src/spec/README.md).

### GitHub Action

Use a reviewed checkout on a disposable runner. This example depends on the sample cart files in your workspace. For a built-in task, omit `adapter`. External modules run only on trusted pushes and manual dispatches. Keep secrets out of the job and check the code on the selected ref.

```yaml
name: Grade the cart
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  regression:
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: xixihhhh/taskproof@37cbbc9c0791df6e351a6358fa34ddac43faeb24
        id: proof
        with:
          task: examples/cart/task.yaml
          adapter: examples/cart/adapter.mjs
```

The [composite action](action.yml) runs a bundled CLI. Optional `release` defaults to `fixed-release`. Outputs are `status`, `exit-code` and `junit` (runner-local XML path). The summary contains only verdicts, counts and redacted JUnit. No artifact is uploaded. Codes 1, 2 and 3 block the job, including missing evidence and invalid input. See [GitHub's security guidance](https://docs.github.com/en/actions/reference/security/secure-use).

### Agent interface

Use Node 22.15+ or 24 LTS. Verify [taskproof-0.3.0.tgz](https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz) against [SHA256SUMS](https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/SHA256SUMS) before installing. Configure the client to launch `taskproof` with arguments `["mcp"]` over stdio. The [server metadata](server.json) links to these manual installation instructions. Only the host may add a reviewed task and `--adapter` at launch. External actions accept the input keys and scalar types shown by their registered reference actions. The stdio server supports the 2025-11-25 initialization handshake and five tools. See the [Skill](skills/taskproof/SKILL.md) for arguments and pinned launch instructions. A new process starts a new attempt.

| Tool | Scope |
|---|---|
| `get_task_brief` | Read the assignment and available action names. |
| `act_in_sandbox` | Perform one action with permitted input fields. |
| `submit_for_grading` | Ask the host to read and grade the current state. Accepts no overrides. |
| `explain_failure` | Inspect the last submission and evidence IDs. |
| `diff_releases` | Compare the two reference releases in independent sessions. |

## Trust and development

Each built-in CLI execution uses a fresh in-memory SQLite database. External adapters own their test data and cleanup. Browser exercises use disposable local storage with an explicit memory fallback. The example outbox has no network transport. The lab works offline after the first successful service worker installation. Use the single HTML file for fully disconnected practice.

Evidence covers the checkpoints and event streams the observer can actually read. An uninstrumented side effect can go unseen. A process that can replace the grader, modify files or edit browser storage is outside this trust boundary. Do not give an evaluated agent shell access to the trusted host. Read [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md) for verification and extension guidelines.

[MIT](LICENSE) · [Discussions](https://github.com/xixihhhh/taskproof/discussions)
