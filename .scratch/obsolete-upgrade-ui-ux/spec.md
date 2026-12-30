# Upgrade Obsolete UI and UX Backlog

Status: resolved
Category: enhancement

## Problem Statement

People using Project Tracker encounter several broken or incomplete workflow improvements in the upgrade backlog: Steps do not have a complete notes and attachment experience, Project and Step due dates are inconsistent, shortcut launch behavior can create duplicate app instances, the initial tab and tab order are not dependable, tile drag previews can duplicate moving cards, running Timer visibility is weak, and Chrome notification actions do not clearly allow continuing work.

The result is more manual navigation, reduced confidence that edits persist, and a less direct view of deadlines and active work.

## Solution

Implement and harden the backlog items as a set of focused enhancements that fit the existing Project, Step, Tab, and Timer models:

- Add persistent Step notes and an explicit, optional local attachment-link workflow.
- Use the existing calendar workflow consistently for both Project and Step due dates, with the same urgency colors.
- Make installed-app launches reuse an existing app view where browser support permits.
- Default and visibly highlight the Top Deck Tab, and persist Tab order in the backend.
- Improve drag previews so the source card is removed while it is being moved and only a single overlay follows the pointer.
- Show running Timers prominently at the top of the application and make running state visually unmistakable.
- Make the browser Check-in notification clearly state and perform a continue/resume action.

No item will silently upload or copy files. Attachments are stored as user-entered links or locations because the existing application has no file-storage service.

## User Stories

1. As an administrator, I want to open notes for a Step, so that I can record details needed to complete it.
2. As an administrator, I want to add a note to a Step, so that important context is retained.
3. As an administrator, I want to edit an existing Step note, so that context stays accurate.
4. As an administrator, I want to delete a Step note, so that obsolete information does not remain.
5. As an administrator, I want Step notes to persist after logout and reload, so that information is not lost.
6. As a person viewing a Project, I want to read Step notes, so that I understand the intended work.
7. As an administrator, I want notes to be associated with the exact Step, so that they are not shown on the wrong work item.
8. As an administrator, I want an empty Step note to remain in a clear empty state, so that I know where to add content.
9. As an administrator, I want to add a local file location or web link to a Step, so that supporting material is easy to find.
10. As an administrator, I want to edit an attachment link, so that a moved or renamed resource can be corrected.
11. As an administrator, I want to remove an attachment link, so that broken or obsolete links disappear.
12. As a person viewing a Step, I want attachment links to show their label and destination, so that I can identify and open the correct resource.
13. As a person using the app on a managed device, I want the app to explain that a local file link may not open from a browser, so that I can use an accessible link instead.
14. As an administrator, I want to add attachment links by drag-and-drop text or file selection where the browser permits it, so that the workflow is convenient.
15. As an administrator, I want the app to store only the link metadata and never upload the file contents, so that existing hosting and privacy constraints are respected.
16. As an administrator, I want invalid attachment values rejected with a clear error, so that unusable links are not saved.
17. As an administrator, I want to set a Project due date using the calendar selector, so that deadlines are easy to choose.
18. As an administrator, I want to change or clear a Project due date, so that it remains accurate.
19. As an administrator, I want a Project due date to persist after reload, so that deadline changes are not lost.
20. As a person viewing a Project, I want to see its due date, so that I can identify deadline expectations.
21. As an administrator, I want the Project calendar to match the same date format and validation used by Steps, so that dates behave consistently.
22. As an administrator, I want to set a Step due date using the calendar selector, so that I can schedule individual work.
23. As an administrator, I want to change or clear a Step due date, so that scheduling changes do not leave stale dates.
24. As a person viewing a Step, I want overdue, soon, and future due dates to use consistent urgency colors, so that priority is clear.
25. As a person viewing a Project, I want its due date urgency and each incomplete Step due date urgency to be calculated in the same way, so that project cards do not rank deadlines inconsistently.
26. As an administrator, I want complete Steps to stop being used to determine a Project's displayed urgency, so that finished work does not distort priority.
27. As an administrator, I want due-date changes to appear immediately, so that I do not need to reload to verify a date.
28. As a person using the app, I want invalid or malformed due dates rejected, so that urgency cannot be calculated incorrectly.
29. As a person opening Project Tracker from an Android app shortcut or launcher, I want an existing app view to be reused, so that duplicate browser tabs are not created.
30. As a person opening the app by shortcut, I want the existing app view to receive focus when supported, so that I return to the same session.
31. As a person installing or opening Project Tracker as a PWA, I want it to use a launch mode that prefers an existing client, so that shortcuts behave predictably.
32. As a person on a browser that does not support launch reuse, I want opening the app to remain safe and usable, so that browser restrictions do not break the shortcut.
33. As an administrator, I want to configure the app icon and shortcut metadata, so that launcher and app-style launch experiences are recognizable.
34. As a person opening the app, I want Top Deck to be the default active Tab whenever it is available, so that the primary work view appears first.
35. As a person opening the app, I want Top Deck to be visibly highlighted when active, so that I can identify the default view.
36. As an administrator, I want Top Deck to be renamed or hidden only through normal Tab behavior, so that defaulting does not bypass existing controls.
37. As an administrator, I want a previously remembered non-Top-Deck Tab not to override the startup default, so that opening the app always begins at Top Deck when it is available.
38. As an administrator, I want Tab order to persist across logout and reload, so that layout changes are retained.
39. As an administrator, I want the backend to return Tabs in the saved order, so that the frontend does not need a separate persisted layout.
40. As an administrator, I want reordering Tabs to save only after a successful drag, so that incomplete drags do not alter persisted order.
41. As an administrator, I want a failed Tab reorder to show an error and restore the previous order, so that the visible layout matches persisted state.
42. As an administrator, I want concurrent drag and edit actions to preserve the same Tab order, so that one action does not overwrite another unexpectedly.
43. As a person dragging a tile, I want the original tile to disappear during the drag, so that I do not see duplicate cards.
44. As a person dragging a tile, I want one preview to follow the pointer, so that the destination is clear.
45. As a person dragging a tile, I want destination placeholders or gap positions to be visually clear, so that I know where the tile will drop.
46. As a person dragging a tile, I want the preview to end cleanly on drop or cancel, so that no stale overlay remains.
47. As a person dragging a tile, I want normal card interactions to remain unaffected outside drag mode, so that existing viewing and editing behavior is preserved.
48. As an administrator, I want tile drag behavior to work with mouse and touch input, so that desktop and mobile users have the same experience.
49. As a person using Timers, I want running Timers to be visible in the top-right application area, so that active work is immediately recognizable.
50. As a person using Timers, I want each active Timer summary to identify the Step or Project it belongs to, so that I know what work is running.
51. As a person using Timers, I want an active Timer summary to show elapsed time, so that I can assess duration at a glance.
52. As a person using Timers, I want running Timer indicators to remain highlighted while active, so that they are not confused with paused Timers.
53. As a person using Timers, I want running Timer indicators to provide optional subdued animation or pulsing, so that activity is apparent without excessive motion.
54. As a person using Timers, I want the active Timer summary to update without requiring a reload, so that elapsed time stays current.
55. As a person with reduced motion preferences, I want Timer activity indicators to avoid flashing or animation, so that the interface remains accessible.
56. As a person using a mobile device, I want the top-right Timer summary to fit the viewport, so that it does not cover navigation or content.
57. As a person using Timers, I want a running Timer summary to offer quick access to pause or continue, so that I can act without navigating to the Timer row.
58. As a person receiving a Check-in notification, I want the action button to clearly say Continue Timer, so that I understand the response.
59. As a person receiving a Check-in notification, I want clicking Continue Timer to keep or resume the existing running Timer, so that active work is not paused unnecessarily.
60. As a person receiving a Check-in notification, I want away time and notification wording to follow existing Check-in preferences, so that notification behavior matches the in-app rules.
61. As a person receiving a Check-in notification, I want the notification to close after I continue, so that stale prompts do not remain.
62. As a person receiving a Check-in notification, I want Continue Timer to act in the background without focusing, opening, or navigating the application, so that I can keep working in my current program.
63. As an administrator, I want no notification action to silently create or switch Timers, so that accidental notification clicks cannot change the intended work.
64. As a person using the app, I want the notification fallback to remain usable when browser notifications are unavailable or permission is denied, so that in-app Check-in behavior still works.

## Implementation Decisions

- Implement Step notes as persistent text stored with the Step, not as browser-only state. The edit surface will use the existing Step interaction and action patterns.
- Keep attachments as lightweight metadata records associated with a Step: a label and a link/location value. Do not copy, upload, or proxy file contents.
- Accept web, relative application, and explicitly entered local-location strings only after basic validation. Clearly distinguish a local file location that may not open outside the device where it exists.
- Use drag-and-drop or file selection as a convenience for extracting a browser-provided link, but do not infer that browser-selected files are uploaded or available elsewhere.
- Use the existing calendar control and date format for Project due dates. Preserve date clearing and malformed-date validation.
- Apply a shared due-date urgency calculation to both Projects and Steps. Unfinished Steps contribute to Project urgency; complete Steps do not.
- Do not alter the urgency thresholds or date format established by the existing due-date selector.
- Add PWA launch metadata that prefers an existing app client when the browser supports it. Degrade gracefully on browsers that do not support launch reuse; do not claim to control browsers beyond the web platform's capabilities.
- Define Top Deck as a named Tab and the startup selection rule. Whenever Tabs are loaded on startup, select Top Deck if it exists, even when another valid Tab was previously remembered. If Top Deck is absent, retain a valid current selection or fall back to the first available Tab.
- Make active Tab selection persist separately from Tab order. Tab order remains server-owned and authoritative.
- Preserve Tab sort order in persisted records and return records in sort order. Reordering will be committed only for the final successful drag result.
- For tile dragging, keep the source slot occupied only as a drop target while removing the original rendered card, and render exactly one drag overlay. On cancellation or drop, remove the overlay and restore the committed tile order.
- Keep tile behavior consistent for Projects and Tabs; do not add duplicate drag implementations where the existing drag-and-drop primitives can be reused.
- Show running Timer summaries in a dedicated top-right app region. The summary is derived from the single authoritative running Timer already owned by the Timer store.
- Keep elapsed-time presentation live and stop all pulsing or flashing under reduced-motion preferences.
- Reuse the existing Continue/Resume Timer behavior for notification actions. Notification Continue must act on the existing running or check-in-paused Timer only and must not start a different Timer. It must act in the background without focusing, opening, or navigating the application.
- The notification action will be named Continue Timer rather than the existing ambiguous Close action. In-app notification fallback remains the primary confirmation path.
- Changes are grouped behind the existing authentication and authorization rules: only administrators may edit notes, attachment metadata, due dates, Tab order, and tile order.

## Testing Decisions

- Exercise externally visible behavior through the existing UI stores and HTTP routes. Tests should assert persisted records, rendered labels, and final visual state rather than private helper structure.
- Test Step notes and attachment metadata through the Step HTTP route and Step UI seam: create, read, update, delete, preserve Step association, reject invalid links, and clear state after reload.
- Test due dates through Project and Step routes and the shared date presentation: calendar selection, clearing, invalid input, persistence, and matching urgency colors for overdue, soon, and future dates.
- Test launch reuse at the metadata/configuration seam: verify PWA launch settings are present and that unsupported browsers retain normal navigation.
- Test Tab behavior through the existing Tab route and Tab store: Top Deck startup precedence and highlight, fallback when Top Deck is absent or the remembered Tab is invalid, persistent reorder after reload, failed reorder rollback, and backend sort-order response.
- Test tile dragging through component interaction: source card is hidden while dragging, exactly one overlay exists, drop commits the final order, cancel restores the original order, and mouse/touch paths do not leave stale overlays.
- Test running Timer summaries through the existing Timer store: one running Timer, live elapsed text, pause/continue actions, responsive placement, highlighted state, and reduced-motion behavior.
- Test notification Continue through the existing Check-in manager seam: notification text/action, correct Timer continuation without focusing or navigating the app, notification dismissal, away-time preferences, and no-op behavior when notifications are denied or unavailable.
- Prior art includes frontend store tests for Timer lifecycle and Check-in behavior, backend Vitest/Supertest route tests for Tabs and Timers, and existing date and drag-and-drop components.

## Out of Scope

- Uploading, copying, indexing, previewing, or virus-scanning file contents.
- A new cloud document store or cross-device local-file access guarantee.
- Native Android, iOS, or desktop app code.
- Browser features that the current browser explicitly does not support.
- Redesigning all Projects or Tabs; this spec changes only the backlog behaviors named above.
- Changes to due-date threshold rules, Check-in interval/grace-period rules, or the single-running-Timer invariant.
- Real-time cross-browser synchronization beyond existing application reload/store behavior.

## Further Notes

- The domain glossary defines Projects, Steps, Tabs, and Timers. Notes and attachments are metadata for a Step and do not create a new work item.
- No ADR currently governs PWA launch behavior, drag-and-drop, due-date urgency, or Tab ordering.
- Browser notification reuse is constrained by notification API support and permission. Implementation must remain fully usable in the app UI when browser notifications are unavailable.
- The remote API server is not run locally. Backend behavior is validated through the repository test harness and deployed through the existing GitHub Actions workflow.

