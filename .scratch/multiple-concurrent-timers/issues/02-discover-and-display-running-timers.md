# 02: Discover and display every running Timer

**What to build:** Restore every persisted running Timer on authenticated application load and present each one in the top-right summary collection with its own work context, live elapsed time, and targeted controls, even when its Project or Step is not loaded or visible.

**Blocked by:** 01 — Record overlapping Timers through existing Step controls.

**Status:** ready-for-agent

- [ ] One authenticated application-wide running-Timer query returns all and only persisted running Timers with Project and Step display context, without one request per summary or dependence on the normal Project response.
- [ ] Discovery includes running work across Tabs and mounted/unmounted Step rows, regardless of Project visibility, archive state, or soft-deleted state; public viewers receive no new Timer data or editing controls.
- [ ] The running query requires authentication and uses deterministic active-segment-start then Timer-ID ordering.
- [ ] Initial authenticated reconciliation replaces canonical running membership from the application-wide snapshot, merges records into loaded Step arrays where available, and never requires a Step row to be mounted for discovery.
- [ ] The top-right region renders one keyed summary for every running Timer rather than an aggregate count or selected Timer, with no duplicate entries or arbitrary collection cap.
- [ ] Every summary identifies its Project and Step using query-supplied context when loaded Project/Step arrays cannot provide it, including private, archived, and soft-deleted work.
- [ ] Every summary calculates and ticks its own elapsed duration from canonical Timer state; discovered but unloaded Timers never display a false zero duration.
- [ ] Summary order follows active-segment start then Timer ID and remains stable while elapsed values update.
- [ ] Each summary's Pause/Continue controls act only on that Timer without changing the active Project or Tab, and existing admin gating remains enforced.
- [ ] While at least one Timer is running, the collection contains running summaries only; no paused cards are mixed into the active collection.
- [ ] The collection wraps or scrolls within the existing responsive header so every summary and control remains reachable on mobile without obstructing navigation or content.
- [ ] Every region and control has an accessible identity that distinguishes its Project and Step, and reduced-motion preferences prevent pulsing or flashing on every summary.
- [ ] Backend query tests cover authentication, all-versus-only-running membership, hidden/deleted work, supplied context, and deterministic order; real-store summary tests cover discovery without Project/Step loading, independent ticking, targeted controls, accessibility, and responsive/reduced-motion behavior.
