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
npm audit --audit-level=low
```

Commit the regenerated Pages files and `action/runtime` with their sources. The HTTP demo and offline checks use 127.0.0.1 on port 4314 by default. Set `TASKPROOF_PORT` to another available port for a parallel run. Run the HTTP and Pages checks sequentially on the same port. Chrome checks start a disposable browser with the mock keychain flag and close it at the end. Install Chrome and Python Playwright for both suites. Recapturing the GIF also needs FFmpeg.

```sh
npm run check:browser
python3 -m venv .lab/venv
.lab/venv/bin/python -m pip install playwright
.lab/venv/bin/python scripts/browser_smoke.py
.lab/venv/bin/python scripts/capture.py
npm run build
```

The browser script can also run against the deployed site with `--url https://xixihhhh.github.io/taskproof/`. It uses a disposable profile and verifies two viewport sizes, no-JS descriptions, both languages, alternate paths, offline reload and preservation of other cache names.

## Adapters

Implement reset, act, observe and grade. Use the [cart adapter](examples/cart/adapter.mjs) as a starting point. The [HTTP example](examples/http-sqlite-app/) reads an independent database and records side effects. Use `taskproof adapter-check examples/cart/task.yaml --adapter examples/cart/adapter.mjs --repeat 20` for the built-in controls. Put resource cleanup in `close()`. For a custom practice page, supply an SDK renderer.

Provide a runAdapterConformance test with repeated use of the same adapter instance. Report any non-determinism and how a fresh read is obtained. A new comparison category should include a failing counterexample, its expected minimal rebuild set and user-facing documentation.

Please submit a focused change and describe how to reproduce it, including the command, expected result and any missing evidence. Maintainers publish signed-off tags from main after the release checks pass.
