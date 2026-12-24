# 06: Clean tile drag previews

**What to build:** Improve Project and Tab dragging so the source tile disappears during the drag, exactly one preview follows the pointer, and drop/cancel leaves no stale overlay or unintended order change.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [ ] The source card remains only as a drop target and is not duplicated during dragging.
- [ ] Exactly one drag preview follows mouse or touch input.
- [ ] Destination positions are visually clear.
- [ ] Cancelling restores the original committed tile order.
- [ ] Dropping commits the final order and removes the overlay.
- [ ] Existing card interactions remain unchanged outside drag mode.

