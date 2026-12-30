# 02: Grouping Timer lifecycle identity

> **Superseded (2026-12-30):** The `multiple-concurrent-timers` tickets are authoritative for every conflict or duplication with this ticket. This ticket is retained only as implementation history and will not be actioned independently. Typed Timer-and-Step lifecycle identity is incorporated into concurrent-Timer ticket 01 and must be implemented there with independent per-Timer behavior rather than the historical singleton lifecycle.

**What to build:** Represent a Timer's identity together with its Step for lifecycle operations, so callers cannot accidentally pair a Timer with the wrong Step.

**Blocked by:** Not applicable (superseded; do not implement independently).

**Status:** wontfix

- [ ] Timer lifecycle operations use one typed identity that includes both the Timer and Step identity.
- [ ] All callers are updated and remain type-safe.
- [ ] Start, stop, and reset still affect the intended Timer and preserve their existing behavior.
