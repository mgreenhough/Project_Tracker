# 01: Aligning Timer elapsed-time calculations

> **Superseded (2026-12-30):** The `multiple-concurrent-timers` tickets are authoritative for every conflict or duplication with this ticket. This ticket is retained only as implementation history and will not be actioned independently. Target-scoped elapsed-time alignment is incorporated into concurrent-Timer ticket 01, with Check-in and notification behavior covered by their dedicated concurrent-Timer tickets. No previous-running-Timer pause or singleton switching behavior may be reintroduced.

**What to build:** Keep elapsed-time results consistent between the frontend's immediate Timer updates and the backend's authoritative lifecycle transitions, so switching or stopping Timers does not produce mismatched recorded time.

**Blocked by:** Not applicable (superseded; do not implement independently).

**Status:** wontfix

- [ ] Starting a Timer preserves the previous running Timer's elapsed time consistently in the frontend and backend.
- [ ] Stopping a Timer and resuming after Check-in preserve the existing elapsed-time and away-time rules.
- [ ] Focused behavior tests cover representative start, stop, and resume transitions without changing product rules.
