# Contributing

Start with a task someone can run twice. Include one correct route, one equivalent route, at least two wrong routes and one absent observer. Keep the fixture deterministic and avoid external identities, secrets or media you cannot publish.

## Local checks

Use Node 24 LTS and npm. The checks also run on the current Node 22 maintenance line.

```sh
npm ci
npm run typecheck
npm run build
npm test
npm run demo
npm run check:package
npm audit --audit-level=high
```

Commit the regenerated Pages files with their sources. Development scripts use port 4284 only. Optional Chrome checks require Python Playwright and an installed Google Chrome. The script starts an isolated browser with the mock keychain flag, closes it and stops its temporary loopback server. To recapture the GIF and social image, also install FFmpeg.

```sh
python3 -m venv .lab/venv
.lab/venv/bin/python -m pip install playwright
.lab/venv/bin/python scripts/browser_smoke.py
.lab/venv/bin/python scripts/capture.py
npm run build
```

The browser script can also run against the deployed site with `--url https://xixihhhh.github.io/taskproof/`. It uses a disposable profile and verifies two viewport sizes, no-JS descriptions, both languages, alternate paths, offline reload and preservation of other cache names.

## Adapters

Implement reset, act, observe and grade. The [Wave Lab example](examples/wave-lab/adapter.ts) separates bytes, application actions and the public adapter. A custom SDK client supplies its own adapter and, for browser practice, its own renderer. CLI additions require review and explicit registration. Do not change the default grading rules just to admit a new app.

Provide a runAdapterConformance test with repeated use of the same adapter instance. Report any non-determinism and how a fresh read is obtained. A new comparison category should include a failing counterexample, its expected minimal rebuild set and user-facing documentation.

Please submit a focused change and describe how to reproduce it, including the command, expected result and any missing evidence. Maintainers publish signed-off tags from main after the release checks pass.
