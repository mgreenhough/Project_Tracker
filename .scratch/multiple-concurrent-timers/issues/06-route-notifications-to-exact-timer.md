# 06: Route each notification to its exact Timer

**What to build:** Make every Check-in notification and Continue Timer action specific to its named Timer so simultaneous prompts remain independent and stale actions cannot affect unrelated work.

**Blocked by:** 04 — Give every Timer an independent Check-in; December workflow corrections 04 — Continue a Timer without foregrounding the app.

**Status:** ready-for-agent

- [ ] Each browser notification has a Timer-specific tag and Project/Step work context, so one Timer's notification cannot replace or dismiss another Timer's notification.
- [ ] Notification action data retains the exact Timer identity, and only a client owning that Timer's active or pending Check-in handles the action.
- [ ] Continue during the grace period cancels only the named Timer's pending pause and schedules its next Check-in without changing any other Timer or Check-in schedule.
- [ ] Continue after a Check-in pause resumes only the named Timer and applies only that Timer's retained away-time state under the existing browser-global preference.
- [ ] Continue never falls back to the first, most recent, or another running Timer, and never silently starts or switches Timers.
- [ ] Stale or unowned notification actions are no-ops and cannot answer, dismiss, pause, resume, or reset another Timer's prompt.
- [ ] Handling a notification dismisses only the corresponding notification; simultaneous notifications for other Timers remain available.
- [ ] Continue Timer preserves background behavior with no focus, window opening, or navigation, and retains the existing no-focus corrections rather than creating a parallel notification path.
- [ ] Per-browser Check-in ownership and the existing service-worker client broadcast model are retained without polling, push, cross-tab leader election, or an exactly-once delivery claim.
- [ ] Notification-effect and service-worker tests cover unique tags, exact action data, active/pending ownership, simultaneous prompts, targeted grace continuation and post-pause resume, independent away-time handling, stale/unowned no-ops, selective dismissal, and background behavior.
- [ ] Fully closed-app continuation remains unsupported and no closed-app scheduling or authenticated worker/backend architecture is introduced.
