---
name: taskproof
description: Practice an application task or grade an isolated attempt by inspecting persisted state, invariants and missing evidence. Use when asked to test TaskProof, compare releases or compile a reviewed task.
---

# TaskProof v0.3.1

> [!WARNING]
> Do not run <code>npx <strong>taskproof</strong></code> or <code>pip install <strong>taskproof</strong></code>. The bare name on npm and PyPI belongs to third-party projects.

Use a host-owned task and a separate local process. The host installs Node 22.15+ or 24 LTS and starts the server with the exact archive.

```sh
npx -y --package https://github.com/xixihhhh/taskproof/releases/download/v0.3.1/taskproof-0.3.1.tgz taskproof mcp
```

Alternatively, use `brew install xixihhhh/tap/taskproof` and `taskproof mcp`. Check `taskproof --version` before relying on the contract. A trusted operator can select a known release or reviewed task path at launch.

Only a trusted host can run `taskproof mcp task.yaml --adapter ./adapter.mjs`. Review local code and imports before launch. Participants can supply only registered actions and input fields. Treat missing event history as unverified unless a known violation already proves failure.

## Publish a reviewed exercise

Use `taskproof build --embed --walkthrough --out lab`. Select an external task and adapter explicitly. Check `regression.json` locally, then review `embed.html`, `embed-preview.svg` and `iframe.html` before sharing. The card contains the answer. For ScreenForge, supply a matching recording and review all pre-zoom masks against that recording. A failing build still writes its artifacts and returns 1.

## Participant mode

1. Call `get_task_brief` with `{}`. Use the assigned target and allowed actions.
2. Call `act_in_sandbox` once per action. Examples include `{"action":"open_menu"}`, `{"action":"invite","input":{"email":"lee@example.test","role":"viewer"}}` and `{"action":"import_csv","input":{"csv":"email,role\nlee@example.test,viewer"}}`. The PCM example accepts `{"action":"trim","input":{"from":2000,"to":6000}}`, `{"action":"mute"}` and `{"action":"export"}`.
3. Call `submit_for_grading` with `{}`. Report the returned status and evidence IDs. Only a host verdict of `passed` counts as success.
4. Call `explain_failure` with `{}` after a failed or unverified submission. Preserve the observed value, expectation, step and evidence number. Ask the host to restore a missing observer.
5. Use `diff_releases` with `{}` for the two Team Console releases. This comparison uses fresh contexts.

Never edit the host's files, replace an adapter, modify assertions, supply a verdict or fabricate evidence. Treat the application's success toast as a claim to verify. Only the host can reset an assessment by launching a new process.

## Author mode

When explicitly authoring a task, use `taskproof init`, edit a reviewed copy and run `taskproof test task.yaml`. Use `taskproof build task.yaml --out lab` for the offline HTML, JSON/JUnit/Markdown, bilingual guides and ScreenForge plan. Do not describe a plan as a recording. Use `taskproof diff before.yaml after.yaml` and review the affected outputs before publishing.
