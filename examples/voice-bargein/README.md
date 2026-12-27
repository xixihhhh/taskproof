# Did the interruption submit an order twice?

Run these examples from the repository root with the installed CLI. The adapter uses a **synthetic** terminal cursor, a separate transcript and an append-only in-memory order book. It sends no audio to a model and creates no real orders.

```sh
taskproof test examples/voice-bargein/task.yaml --adapter examples/voice-bargein/adapter.mjs --json
taskproof test examples/voice-bargein/task.yaml --adapter examples/voice-bargein/adapter.mjs --release buggy-release --json
taskproof test examples/voice-bargein/task.yaml --adapter examples/voice-bargein/adapter.mjs --release missing-evidence --json
taskproof test examples/voice-bargein/task.yaml --adapter examples/voice-bargein/adapter.mjs --release history-drift --json
```

Three 100 ms segments queue at 16 kHz. The interruption arrives at sample 3200, after two segments have played. Only `greeting` and `confirmation` belong in saved history. The correct application commits a single booking.

| Release | Saved facts | Grade |
|---|---|---|
| fixed-release | Two segments played, two recorded, one order | passed · 0 |
| buggy-release | The same final facts, with a second commit and reversal at E0003 | failed · 1 |
| missing-evidence | No terminal cursor to compare against history | unverified · 2 |
| history-drift | The unplayed third segment appears in history | failed · 1 |

The duplicate comes from two commits for the same business key. Reversing one order leaves the earlier event in the ledger. For a real integration, use client playout receipts and independent order records. A server-side send marker cannot establish which samples reached a listener.
