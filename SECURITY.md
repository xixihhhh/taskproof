# Security and trust model

## What a result means

TaskProof v0.2.0 grades the observations supplied by an operator-selected adapter. The built-in CLI examples re-read a private SQLite database. The browser uses a disposable local storage namespace and labels its memory fallback. External adapters must establish their own tenant boundaries and evidence sources.

The host owns the task, adapter, process and evidence storage. Give an assessed agent only the five stdio tools. Do not grant the participant shell, database, repository, process-debugging or browser-storage access to this host. A locally editable JSON report is evidence for review, not a tamper-proof attestation. Browser practice is suitable for learning.

## Operating guidance

- Use fabricated, non-sensitive fixtures and disposable environments. Reports include observed values. Avoid real accounts, credentials and external delivery. The example outbox is an isolated local array with no mail transport.
- Only a trusted operator should provide `--adapter`. The entry point must be a regular local `.mjs` file within the working directory, no larger than 1 MiB. Absolute paths, URLs, parent segments, and links are rejected. Review the file, everything it imports and the task inputs. Keep the checkout unchanged during execution.
- A child process protects the CLI output stream and limits operation time. It still runs trusted code with your permissions. Keep secrets out of its environment. Never pass participant-controlled code, URLs, SQL or shell arguments through adapter hooks. Validate values before using them.
- Choose a fresh trusted output directory. Build output may replace files with the same artifact names. Do not run tasks under untrusted filesystem permissions. Review generated HTML before redistribution.
- Use an independent append-only source for event invariants. Missing, truncated, rewritten or gapped event history prevents a pass. A dishonest observer or an initial log that silently omits events can still hide an effect. Keep the business log and grading code beyond participant control.
- Never accept a success toast, a suggested answer or an incomplete report as approval. Missing evidence and observer disagreement cannot promote a run to passed.
- The stdio service is one session per process. Wrap it in your own process limits and isolation when consuming untrusted requests. The CLI does not host a public grading endpoint.
- The Pages service worker manages caches with the taskproof-pwa- prefix inside a shared origin. Use a dedicated origin for sensitive deployments. Do not place private material on the public site.

## GitHub Action

Use a full commit SHA, a disposable hosted runner, read-only contents permission, disabled checkout credentials and an explicit job timeout. Use reviewed code on a protected branch. Keep `pull_request_target` and untrusted checkouts away from privileged jobs.

The action only accepts workspace adapters on push and manual dispatch. These event checks cannot determine whether a ref was reviewed. The CLI receives a minimal environment without GitHub command files. The adapter has Node filesystem permissions for its own directory and temporary working data. These restrictions do not provide a hostile-code sandbox or block network access. Run real browser adapters in a separate controlled test environment.

The action captures the CLI result in memory and publishes fixed labels and counts. Only redacted JUnit is written to the runner and step summary. No artifact is uploaded. A local CLI build intentionally includes observations and differences. Do not publish raw local reports from private applications.

## Reporting

Use the repository's private vulnerability reporting channel if available. Otherwise ask the maintainer for a private channel without posting sensitive details. Include the version, a minimal fabricated fixture and the observed outcome. The supported release line is 0.2.x.
