# One order, one charge

Run from the TaskProof checkout or an extracted release.

```sh
cd examples/payment-idempotency
taskproof test task.yaml --adapter adapter.mjs
taskproof build task.yaml --adapter adapter.mjs --release buggy-release --embed --walkthrough --out proof
taskproof adapter-check task.yaml --adapter adapter.mjs --repeat 20
```

The build command deliberately exits 1 and still writes the exercise, report and ScreenForge project. Both releases acknowledge the same event twice with “已下单成功”. The fixed service claims the merchant and event in the same SQLite transaction as the debit. The faulty service ignores the failed claim. A separate read-only connection finds two charges and 4980 cents instead of one charge and 2490 cents.

`rollback` posts a compensating credit. The net count and balance recover but the database trigger retains `payment.duplicate`. `missing-evidence` withholds the count and exits 2. The database lives in a fresh temporary directory until reset or close. This is a local ledger fixture with no external payments. Use synthetic identifiers and reconcile your own processor's immutable transaction records when adapting it.

In a checkout with Chrome and the development dependencies installed, set `TASKPROOF_BROWSER=chrome` to use the local [checkout page](app.html). The browser driver checks the marked fields against the source masks and reads the rendered receipt. The 1280×720 reference layout reserves three pre-zoom masks for customer, card and webhook details. Adjust those rectangles to your recording and review the frames before sharing.
