# 05: Top Deck default and persistent Tab order

**What to build:** Default to and visibly highlight Top Deck on startup whenever it is available, preserve normal Tab selection during use, and persist Tab sort order across logout and reload.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] Opening selects Top Deck whenever it is available, even when another valid Tab was previously remembered.
- [ ] Top Deck is visibly highlighted when active.
- [ ] A previously remembered non-Top-Deck Tab does not override the startup default.
- [ ] An invalid remembered Tab falls back to Top Deck or the first available Tab.
- [ ] Tab reorder is saved in dependency order and returned by the backend in that order.
- [ ] A failed reorder restores the prior order and shows an error.

