# 05: Pause every running Timer on page hide

**What to build:** Apply the established best-effort page-hide pause to every running Timer, including discovered or unloaded work, without turning it into a Check-in rule or adding bulk Timer controls.

**Blocked by:** 02 — Discover and display every running Timer.

**Status:** ready-for-agent

- [ ] Closing or hiding the application sends best-effort authenticated keepalive pause handling for every canonically running Timer.
- [ ] No running Timer is skipped because it was not selected, belonged to another Tab, or was absent from loaded Project/Step arrays.
- [ ] Timers with Check-in disabled are still paused on page hide; that setting suppresses Check-ins only and does not exempt a Timer from the page-close rule.
- [ ] Page-hide handling uses existing target-specific Timer pause behavior and introduces no global pause-all control or new user-facing bulk workflow.
- [ ] Pending Check-in and away-time state for a Timer already paused by Check-in is not erased merely because other running Timers are paused on page hide.
- [ ] The implementation preserves the established best-effort browser boundary and does not claim guaranteed delivery, polling, push, or exactly-once cross-client behavior.
- [ ] Tests with multiple running Timers verify that every running ID receives authenticated keepalive pause handling, including discovered/unloaded and Check-in-disabled Timers, while unrelated pending Check-in state remains intact.
- [ ] Domain documentation clearly distinguishes page-hide pause from Check-in grace-period pause.
