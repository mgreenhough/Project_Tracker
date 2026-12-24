# 02: Grouping Timer lifecycle identity

**What to build:** Represent a Timer's identity together with its Step for lifecycle operations, so callers cannot accidentally pair a Timer with the wrong Step.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Timer lifecycle operations use one typed identity that includes both the Timer and Step identity.
- [ ] All callers are updated and remain type-safe.
- [ ] Start, stop, and reset still affect the intended Timer and preserve their existing behavior.
