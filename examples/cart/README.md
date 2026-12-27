# Cart

Run from a checkout with the CLI installed. The example uses a serialized in-memory cart. For a separate database reader, use the [HTTP lab](../http-sqlite-app/).

```sh
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs
taskproof test examples/cart/task.yaml --adapter examples/cart/adapter.mjs --actions examples/cart/shortcut.json
taskproof adapter-check examples/cart/task.yaml --adapter examples/cart/adapter.mjs --repeat 20
```

Both action paths leave two items. Add one of these options to the first command to exercise a fault.

| Option | Evidence | Result |
|---|---|---|
| `--release buggy-release` | The app acknowledges additions but saves zero items | failed · 1 |
| `--release rollback` | A checkout starts and reverses during one addition | failed · 1 |
| `--missing-evidence checkout` | The saved checkout field is unavailable | unverified · 2 |
| `--missing-evidence observedEvents` | No log is available to check the event rule | unverified · 2 |

For an MCP session, use the same arguments with `taskproof mcp`. Call `act_in_sandbox` with `{"action":"set_two"}`, then `submit_for_grading` with `{}`.
