# Two workspaces, one local record ID

```sh
cd examples/rbac-tenant-isolation
taskproof test task.yaml --adapter adapter.mjs
taskproof build task.yaml --adapter adapter.mjs --release buggy-release --embed --walkthrough --out proof
taskproof adapter-check task.yaml --adapter adapter.mjs --repeat 20
```

The faulty build intentionally returns 1. Both tenants have record 7. The service requires an editor to save, and the fixed queries scope reads and writes by tenant **and** ID. The faulty queries omit the tenant predicate. On refresh a peer row becomes visible. A separate read-only SQLite connection inspects the saved revisions, the materialized screen and an ordered trigger log without copying peer contents into evidence.

With `rollback` the application restores the peer row and removes it from the screen before returning. Both violations remain in the event log. With `missing-evidence` the log is unavailable and the grade is unverified (exit 2). Use a dedicated synthetic database, trusted identity and independent audit source when adapting this example. In a checkout with Chrome and development dependencies installed, set `TASKPROOF_BROWSER=chrome` to click through the [workspace page](app.html) and check the marked regions. The supplied pre-zoom rectangles assume the 1280×720 reference layout and require review with your own capture.
