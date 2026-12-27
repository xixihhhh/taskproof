# TaskProof

**Two green toasts. Only one passes.** Invite a viewer in two releases of a real local team console. Both say it worked. One stores an administrator.

[Try the lab](https://xixihhhh.github.io/taskproof/) · [简体中文](README.zh-CN.md) · [Task schema](src/spec/task.schema.json) · [Adapter SDK](#bring-your-own-app) · [Agent Skill](skills/taskproof/SKILL.md) · [Release](https://github.com/xixihhhh/taskproof/releases/tag/v0.1.0)

[![CI](https://github.com/xixihhhh/taskproof/actions/workflows/ci.yml/badge.svg)](https://github.com/xixihhhh/taskproof/actions/workflows/ci.yml)
[![Security](https://github.com/xixihhhh/taskproof/actions/workflows/security.yml/badge.svg)](https://github.com/xixihhhh/taskproof/actions/workflows/security.yml)

[![30 seconds in the real lab. Inspect a wrong role, switch releases, import CSV and open the four outputs.](docs/assets/demo.gif)](https://xixihhhh.github.io/taskproof/)

TaskProof uses one reviewable [task.yaml](examples/team-console/task.yaml) for a human exercise, an agent evaluation, a regression test and the guide that explains it. **The reference route is just one demonstration.** Both the menu and a one-step CSV import earn the same pass. Restoring an administrator after briefly demoting them still fails an invariant.

## Try it in 30 seconds

Open the [browser lab](https://xixihhhh.github.io/taskproof/). Click **Fixed release**, then **Import CSV** and **Import members**. Compare it with **Buggy release**. **Omit role evidence** shows the third verdict. Switch the task selector to **trim.silent** to edit and download a real PCM WAV.

Run all eight built-in cases without a model, API key or checkout. Use Node.js 22.15+ or 24 LTS. First installation requires network access.

```sh
npx -y --package https://github.com/xixihhhh/taskproof/releases/download/v0.1.0/taskproof-0.1.0.tgz taskproof demo
```

The demo checks its expected failures. A normal test against the faulty release exits 1 and explains the discrepancy.

```text
role_after_reload: expected "viewer", got "admin" (step 2, E0003)
```

## Install and build

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.1.0/taskproof-0.1.0.tgz
taskproof --version
taskproof init
taskproof test task.yaml
taskproof build task.yaml --out lab
taskproof diff buggy-release fixed-release
taskproof explain lab/regression.json
```

Homebrew users can run `brew install xixihhhh/tap/taskproof` once the [tap](https://github.com/xixihhhh/homebrew-tap) publishes the formula. The release archive is the source of truth for v0.1.0.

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

Install the archive as a project dependency and save the following ES module next to an editable task. This tiny cart replaces the team fixture. The same SDK calls can wrap an isolated Playwright page or an API. Learn from the [full team adapter](examples/team-console/adapter.ts).

```js
import { parseTask, gradeEvidence, runAdapterConformance } from 'taskproof'
import { readFileSync } from 'node:fs'
const task = parseTask(readFileSync('examples/cart/task.yaml', 'utf8'))
function cart() {
  let saved = ''
  return {
    reset(f) { saved = JSON.stringify(f) },
    act(a) {
      const state = JSON.parse(saved)
      if (a.type === 'add') state.count++
      else if (a.type === 'set_two') state.count = 2
      else throw Error('Unknown action')
      saved = JSON.stringify(state)
    },
    observe() { return JSON.parse(saved) },
    grade: gradeEvidence
  }
}
console.log(await runAdapterConformance(task, cart, [
  { name: 'shortcut', actions: [{ type: 'set_two' }], expected: 'passed' },
  { name: 'empty', actions: [], expected: 'failed' }
], 20))
```

Copy [the cart task](examples/cart/task.yaml) for this snippet. The `TaskAdapter` methods can be asynchronous. The host owns the adapter and fixture. Return facts from a fresh read, never an agent-provided verdict. The SDK independently re-evaluates the declarative rules. Use `new Session(task, adapter)` for incremental actions or `compile(task, adapter, outDir, release, browserRenderer)` to supply a custom HTML renderer. The CLI executes only the two reviewed built-in apps.

### Protocol

- [JSON Schema 2020-12](src/spec/task.schema.json) defines `taskproof.task.v1`. The parser accepts YAML or JSON, checks references, rejects duplicate IDs and requires a matching bilingual guide for each demonstration step.
- `fixture` seeds the app. `allowedActions` controls the vocabulary. Each predicate compares one observed JSON value using structural equality. `invariants` apply after reset and every action. `goal` applies on submission. Required fields must be present even before the goal is achieved. Use an explicit null for a known absent value.
- `reference` and `guide` are authoring data. `outputs` selects practice, regression, guide and walkthrough independently. The [format notes](src/spec/README.md) describe time, storage and diff boundaries.

### Agent interface

Run `taskproof mcp` as a child process. The stdio server supports the 2025-11-25 initialization handshake and five tools. See the [Skill](skills/taskproof/SKILL.md) for arguments and pinned launch instructions. A new process starts a new attempt.

| Tool | Scope |
|---|---|
| `get_task_brief` | Read the assignment and available action names. |
| `act_in_sandbox` | Perform one action with permitted input fields. |
| `submit_for_grading` | Ask the host to read and grade the current state. Accepts no overrides. |
| `explain_failure` | Inspect the last submission and evidence IDs. |
| `diff_releases` | Compare the two reference releases in independent sessions. |

## Trust and development

Each CLI execution uses a fresh in-memory SQLite database. Browser exercises use disposable local storage with an explicit memory fallback. The example outbox has no network transport. The lab works offline after the first successful service worker installation. Use the single HTML file for fully disconnected practice.

Evidence covers observable checkpoints. A process that can replace the grader, modify files or edit browser storage is outside this trust boundary. Do not give an evaluated agent shell access to the trusted host. Read [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md) for verification and extension guidelines.

[MIT](LICENSE) · [Discussions](https://github.com/xixihhhh/taskproof/discussions)
