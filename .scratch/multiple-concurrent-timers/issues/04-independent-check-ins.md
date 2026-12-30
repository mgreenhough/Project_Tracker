# 04: Give every Timer an independent Check-in

**What to build:** Give each running Timer its own Check-in schedule, grace period, pending state, away-time accounting, and identifiable in-app prompt so answering or expiring one Check-in never changes another Timer.

**Blocked by:** 02 — Discover and display every running Timer.

**Status:** ready-for-agent

- [ ] Every running Timer has an independent Check-in interval and grace period keyed by Timer identity; starting or changing one Timer does not suppress, restart, or reset another Timer's Check-in effects.
- [ ] An expired grace period pauses only its associated Timer, leaves every other Timer running, and updates only the corresponding top-right summary.
- [ ] Pending Check-in records retain their Timer identity and Project/Step context after their Timer leaves the running-only summary, allowing the correct paused Timer to be resumed or skipped later.
- [ ] Coincident in-app Check-ins are all retained and queued one modal at a time; each modal identifies its Project, Step, and Timer rather than overwriting or silently answering another prompt.
- [ ] Resume and Skip act only on the identified pending Timer, and Resume works from canonical/discovered Timer state without requiring a mounted Step row.
- [ ] Away time accumulates separately for each Check-in-paused Timer and is included or excluded only for that Timer on resume according to the existing browser-global preference.
- [ ] Check-in-disabled remains per Timer: enabling or disabling it schedules or cancels only that Timer's effects and never restarts another Timer's interval.
- [ ] Pause, resume, reset, delete, and other lifecycle transitions schedule or cancel Check-in effects only for their target Timer.
- [ ] When browser notifications are unavailable or denied, independent in-app Check-in handling and the queued modal fallback remain usable for every Timer.
- [ ] Existing browser-global Check-in interval, enabled, and away-time preferences remain shared without introducing per-Timer preference settings.
- [ ] Controlled-clock tests with two or more Timers cover independent intervals/expiry, targeted Resume/Skip, coincident modal queueing, pending retention, independent away-time accounting, per-Timer disabled behavior, notification-denied fallback, and summary synchronization.
- [ ] Domain documentation distinguishes Check-in automatic pause from the separate page-hide pause while retaining existing single-Timer Check-in behavior.
