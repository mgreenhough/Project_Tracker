# 01: Record overlapping Timers through existing Step controls

**What to build:** Let an administrator start, pause, resume, reset, or delete any Step's Timer without implicitly changing another Timer, while every Timer continues accumulating time independently and Project/Tab totals remain additive.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Starting Timer B through the existing Step controls leaves running Timer A's running state, banked elapsed time, and active-segment start untouched.
- [ ] Any number of Timers can run concurrently, and two starts submitted close together persist both running states without an arbitrary concurrency limit.
- [ ] Starting an already-running Timer is an idempotent no-op that returns its current record without banking time, duplicating time, or restarting its active segment.
- [ ] Pause, resume, reset, and delete change only their target Timer; paused time is preserved and existing Step-control interactions remain familiar.
- [ ] Lifecycle operations use one typed identity containing both Timer and Step identity, and every caller remains type-safe so a Timer cannot be paired with the wrong Step.
- [ ] Frontend immediate elapsed-time updates and backend authoritative lifecycle transitions use consistent per-Timer arithmetic for start, stop, and resume, preserving banked time without changing another Timer; focused behavior tests cover these transitions without reintroducing singleton switching.
- [ ] Lifecycle response envelopes remain compatible: changed records are merged into frontend state, and a one-record start response never removes or resets an unrelated running Timer.
- [ ] Optimistic lifecycle state is target-scoped and backed by a canonical ID-keyed running collection rather than a second parallel store; existing single-Timer consumers remain operational until later slices migrate them.
- [ ] Failed lifecycle operations produce a visible error and never silently succeed, invent running Timers, or corrupt unrelated Timer state.
- [ ] Project and Tab totals include every associated Timer's banked and active durations independently, so overlapping durations are additive and may exceed wall-clock time; existing Tab deletion filtering remains unchanged.
- [ ] External-behavior tests cover independent and racing starts, already-running idempotency, target isolation, one-record response reconciliation, failure handling, and concurrent active-plus-banked Project/Tab totals.
- [ ] The domain glossary and earlier Timer lifecycle documentation no longer impose a global single-running-Timer invariant, while unrelated lifecycle guarantees remain intact.
- [ ] The existing SQLite record model and Timer-to-Step association are retained without a schema migration.
