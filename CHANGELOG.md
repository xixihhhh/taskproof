# TaskProof v0.3.1 · 2027-01-02

- **Full MCP 2026 Tool Annotations (5/5 tools)**: Added `annotations` (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) across all 5 stdio MCP tools (`get_task_brief`, `act_in_sandbox`, `submit_for_grading`, `explain_failure`, `diff_releases`) and added explicit boolean-hint assertions in `tests/mcp.test.ts`.
- **Official Plugin Directory Manifest & Brand Icon**: Added `.claude-plugin/plugin.json` and a bespoke 512×512 PNG brand icon (`.claude-plugin/icon.png`), passing `claude plugin validate --strict .` with 0 `ICON_MISSING` and 0 `MANIFEST_NOT_FOUND`.
- Refreshed offline PWA service worker cache revision and embedded docs metadata to `v0.3.1`.

# TaskProof v0.3.0 · 2026-12-27

[Try the payment exercise](https://xixihhhh.github.io/taskproof/embed.html#en) · [中文实训](https://xixihhhh.github.io/taskproof/embed.html#zh)

- `taskproof build --embed` creates a standalone evidence challenge, a script-free SVG preview and a sandboxed iframe snippet.
- `taskproof build --walkthrough` turns adapter observations into a ScreenForge 0.3+ camera plan with failure zooms, expected and observed values, and source-space masks. Attach a matching recording.
- Two new SQLite fixtures cover duplicate webhook charges and cross-tenant reads and writes. Try Chrome controls, compensating operations and incomplete evidence.

> [!WARNING]
> Do not run <code>npx <strong>taskproof</strong></code> or <code>pip install <strong>taskproof</strong></code>. The bare name on npm and PyPI belongs to third-party projects.

Use Node.js 22.15+ or 24 LTS. Verify `taskproof-0.3.0.tgz` against `SHA256SUMS` before installing.

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.3.0/taskproof-0.3.0.tgz
taskproof build --embed --walkthrough --out lab
```

# TaskProof v0.2.0 · 2026-12-27

Give TaskProof one reviewed local adapter and a task. Run the same assignment in CI, a terminal or an MCP session.

- Load a local `.mjs` module for `test`, `build` and `mcp`. Run five repeatable positive and negative controls with `adapter-check`.
- Write a regression using only goals, invariants, required evidence and reference actions. Guide and practice exports still check their bilingual steps.
- Catch forbidden side effects that reverse before the next snapshot. An incomplete event stream blocks a pass.
- Try the [cart](https://github.com/xixihhhh/taskproof/tree/v0.2.0/examples/cart), [HTTP + SQLite app](https://github.com/xixihhhh/taskproof/tree/v0.2.0/examples/http-sqlite-app) or [simulated interrupted call](https://github.com/xixihhhh/taskproof/tree/v0.2.0/examples/voice-bargein).
- Use the [GitHub Action](https://github.com/xixihhhh/taskproof/blob/v0.2.0/README.md#github-action) for a redacted summary and JUnit. Review [MCP setup](https://github.com/xixihhhh/taskproof/blob/v0.2.0/README.md#agent-interface) to start the local stdio server.

Use Node.js 22.15+ or 24 LTS. Download `taskproof-0.2.0.tgz` and compare it with `SHA256SUMS`. The external adapter executes trusted code. Use isolated, synthetic fixtures.

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.2.0/taskproof-0.2.0.tgz
taskproof demo
```

# TaskProof v0.1.0 · 2026-12-27

Try the [live exercise](https://xixihhhh.github.io/taskproof/) or [中文实训台](https://xixihhhh.github.io/taskproof/zh/).

- Demonstrate a green invitation toast that reloads as an administrator. The fixed release accepts menu and CSV routes.
- Grade state and side effects through a public adapter interface with deterministic replay checks and missing-evidence handling.
- Edit real mono PCM bytes in Wave Lab and verify the exported file.
- Compile a single-file practice lab, JSON and JUnit evidence, Markdown reports, bilingual guides and a ScreenForge camera plan.
- Compare task versions, run five scoped MCP tools, or use the pinned [Agent Skill](https://github.com/xixihhhh/taskproof/blob/main/skills/taskproof/SKILL.md).

Use Node.js 22.15+ or 24 LTS. Install the attached archive or check its SHA-256 against SHA256SUMS. The media plan requires a separate recording. Browser practice runs on disposable local fixtures.
