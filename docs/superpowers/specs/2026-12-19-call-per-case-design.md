# One call per case: design and plan

**Intent.** On Run test, choose between one call that works through the whole suite (default, as before) and one call
per case, several at once, with the call options shown before anything starts.

**Approach (picked).** Each case is its own run, grouped in a batch: rooms, recordings, scoring and claiming are already
per run. Rejected: one run holding many calls (reworks all of those).

**Decided**
- Options: calls at once (up to 32), max minutes per call, repeat. Single call shows calls at once only when repeated.
- `runs.snapshot` carries `split: true`, the one case, and `maxMinutes`. No migration.
- Batch page: one row per call with its case, average of scored calls on top; failed calls shown, not averaged.
- Per-case briefing has its own wording.
- Per-case runs stay out of regression alerts, their baselines and the score-stability view.
- One `run.finished` notification per per-case batch, none per call.
- Scope: Run test page. Batches dialog, schedules and the public API do not offer it.

**Plan**
1. `lib/call-plan.ts` + check: which runs to queue, clamps, average.
2. `queueRun` / `queueBatch`: `caseKey`, `perCase`, `maxMinutes`.
3. Worker: time limit and briefing from the snapshot; alerts skip; batch completion sweep + summary notification.
4. `listRuns` / `listBatches`, batch page, batches list.
5. Run test page: Call setup card. Docs line.
