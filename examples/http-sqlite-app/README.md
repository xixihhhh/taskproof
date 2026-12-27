# Two additions, one independent reader

[app.mjs](app.mjs) owns a temporary SQLite database and an HTTP page. [adapter.mjs](adapter.mjs) is the single integration file. It starts a fresh app per reset, waits for an increasing revision after each POST and opens a separate read-only connection for each observation. A database trigger records checkout transitions. Closing removes the tenant, database, server and any browser opened by the adapter.

From a source checkout with Node 22.15+ or 24 and an installed CLI, the default HTTP transport needs no browser or other service.

```sh
taskproof test examples/http-sqlite-app/task.yaml --adapter examples/http-sqlite-app/adapter.mjs --json
taskproof adapter-check examples/http-sqlite-app/task.yaml --adapter examples/http-sqlite-app/adapter.mjs --repeat 20
```

To drive the **same app** in real Chrome, install Chrome and run `npm ci && npm run build` in the repository root. Playwright Core is a development dependency. The browser context blocks other URLs, service workers and downloads. Chrome runs headlessly with the mock keychain. The adapter reloads the page before the final read.

```sh
TASKPROOF_BROWSER=chrome node dist/src/cli/index.js test examples/http-sqlite-app/task.yaml --adapter examples/http-sqlite-app/adapter.mjs --release rollback --json
npm run check:browser
```

The first command intentionally exits 1. The second checks all four scenarios in both desktop and mobile layouts. Each test verifies that the port can be reused. Set `TASKPROOF_VIEWPORT=mobile` for an individual mobile run. Use `TASKPROOF_PORT` to choose an available port from 1024 to 65535. The default is 4314. The only bind address is 127.0.0.1. Use distinct ports for concurrent processes.

| Release | What happens behind the same success message | Grade |
|---|---|---|
| fixed-release | Counts 0 → 1 → 2, no checkout | passed |
| buggy-release | The acknowledgement advances, the quantity stays at zero | failed |
| rollback | Checkout starts and reverses between two reads | failed |
| missing-evidence | The observer omits the checkout field | unverified |

Use disposable tenants and a reviewed observer for your own app. This example makes no external purchases or requests. It tests HTTP persistence locally and does not validate a remote deployment.
