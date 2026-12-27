# Security and trust model

## What a result means

TaskProof v0.1.0 grades the observations supplied by an operator-selected adapter. The CLI re-reads a transaction committed to a private SQLite database. The browser uses a fresh, disposable local storage namespace and labels its memory fallback. Neither mode attests to another website, a deployment or a user identity.

The host owns the task, adapter, process and evidence storage. Give an assessed agent only the five stdio tools. Do not grant the participant shell, database, repository, process-debugging or browser-storage access to this host. A locally editable JSON report is evidence for review, not a tamper-proof attestation. Browser practice is suitable for learning.

## Operating guidance

- Use fabricated, non-sensitive fixtures and disposable environments. Reports include observed values. Avoid real accounts, credentials and external delivery. The example outbox is an isolated local array with no mail transport.
- The CLI accepts declarative tasks and built-in adapter IDs. It does not load arbitrary executable plugins by path. SDK adapters and custom HTML renderers execute code with the host's permissions. Review them as code.
- Choose a fresh trusted output directory. Build output may replace files with the same artifact names. Do not run tasks under untrusted filesystem permissions. Review generated HTML before redistribution.
- Supply independent observations after each action. If a forbidden effect can appear and disappear inside one action, instrument the application with an append-only event source. A sampled snapshot alone cannot reveal every transient change.
- Never accept a success toast, a suggested answer or an incomplete report as approval. Missing evidence and observer disagreement cannot promote a run to passed.
- The stdio service is one session per process. Wrap it in your own process limits and isolation when consuming untrusted requests. The CLI does not host a public grading endpoint.
- The Pages service worker manages caches with the taskproof-pwa- prefix inside a shared origin. Use a dedicated origin for sensitive deployments. Do not place private material on the public site.

## Reporting

Use the repository's private vulnerability reporting channel if available. Otherwise ask the maintainer for a private channel without posting sensitive details. Include the version, a minimal fabricated fixture and the observed outcome. The supported release line is 0.1.x.
