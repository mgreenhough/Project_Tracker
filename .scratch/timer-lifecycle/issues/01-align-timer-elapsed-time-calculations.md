# 01: Aligning Timer elapsed-time calculations

**What to build:** Keep elapsed-time results consistent between the frontend's immediate Timer updates and the backend's authoritative lifecycle transitions, so switching or stopping Timers does not produce mismatched recorded time.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Starting a Timer preserves the previous running Timer's elapsed time consistently in the frontend and backend.
- [ ] Stopping a Timer and resuming after Check-in preserve the existing elapsed-time and away-time rules.
- [ ] Focused behavior tests cover representative start, stop, and resume transitions without changing product rules.
