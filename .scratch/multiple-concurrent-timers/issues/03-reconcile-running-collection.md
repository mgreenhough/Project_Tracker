# 03: Keep the running collection trustworthy through recovery

**What to build:** Keep the top-right Timer collection authoritative when the person returns to the app or an operation fails, and preserve the existing single Paused-card fallback only when no Timers remain running.

**Blocked by:** 02 — Discover and display every running Timer.

**Status:** ready-for-agent

- [ ] Becoming visible or receiving window focus refreshes the complete application-wide running snapshot; no polling, server push, or cross-tab leader election is introduced.
- [ ] Snapshot reconciliation removes stale or duplicate running entries and preserves query-supplied context for records absent from loaded Project/Step arrays.
- [ ] A failed Timer operation refreshes the complete authoritative running collection and reports an explicit visible error without inventing, dropping, or silently altering unrelated running Timers.
- [ ] Changed-record lifecycle responses merge only their targets and never act as application-wide snapshots or reorder unrelated cards.
- [ ] Elapsed-time ticks, focus refreshes, and unrelated lifecycle responses preserve active-segment-start/Timer-ID ordering unless the underlying ordering values actually change.
- [ ] While any Timer is running, only running summaries appear; when the last running Timer pauses, the most recently running Timer remains as one Paused summary with Continue.
- [ ] A fresh authenticated load with neither a running Timer nor a remembered paused Timer renders an empty region.
- [ ] Paused fallback state identifies an actual remembered paused record and never resurrects a deleted or otherwise stale Timer.
- [ ] Continue on the final Paused summary resumes exactly that Timer, including discovered work without a loaded Step row, without switching the selected Project or Tab.
- [ ] Logout or authentication loss clears or hides discovered running state and remembered paused state so another viewer cannot inherit private active-work context.
- [ ] Tests cover visibility/focus recovery, stale membership replacement, full-snapshot failure recovery with visible errors, stable ordering, running-only filtering, final-paused Continue, empty state, deletion, and logout/auth-loss behavior.
