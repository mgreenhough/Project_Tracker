# 05: Top Deck default and persistent Tab order

**What to build:** Default to and visibly highlight Top Deck when no valid Tab is remembered, persist active Tab selection, and persist Tab sort order across logout and reload.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] Opening with no valid active Tab selects Top Deck when available.
- [ ] Top Deck is visibly highlighted when active.
- [ ] A valid remembered active Tab remains selected across reload/logout.
- [ ] An invalid remembered Tab falls back to Top Deck or the first available Tab.
- [ ] Tab reorder is saved in dependency order and returned by the backend in that order.
- [ ] A failed reorder restores the prior order and shows an error.

