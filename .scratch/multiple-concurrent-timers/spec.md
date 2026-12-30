# Support multiple concurrent Timers

Status: ready-for-agent
Category: enhancement

## Problem Statement

Project Tracker currently enforces a global single-running-Timer rule: starting a Timer on one Step pauses the Timer already running on another Step. This prevents people from recording overlapping work and makes starting new work unexpectedly change existing time tracking.

The new top-right running Timer summary, Timer lifecycle state, Check-in coordination, and notification behavior are also designed around one authoritative running Timer. Merely removing the backend pause would therefore leave an incomplete experience: people need every running Timer to remain visible and each control or Check-in response to affect the intended Timer only.

## Solution

Allow any number of Timers to run concurrently, each associated with its existing Step and accumulating elapsed time independently. Starting, pausing, resuming, resetting, or deleting one Timer must not implicitly change another Timer. Starting an already-running Timer is an idempotent no-op that returns its current record without resetting its active segment.

Extend the existing top-right running Timer summary into a collection containing one summary for every running Timer. Each summary retains the current work context, live elapsed time, running treatment, quick controls, responsive behavior, and reduced-motion behavior. An authenticated application-wide running-Timer query must discover every persisted running Timer, including work omitted from the normal Project response and Steps that have not been opened or mounted.

While at least one Timer is running, the collection contains running summaries only. When the last running Timer pauses, retain the existing most-recently-running summary as a Paused card with Continue so the current quick-Continue behavior is not lost. If there is no running or remembered paused Timer, the region remains empty.

Make Check-ins and Continue Timer notification actions Timer-specific. Each running Timer follows the existing Check-in rules independently, and responding to one prompt or notification never pauses, resumes, resets, or starts another Timer. The backend remains authoritative; running state is refreshed on initial authenticated load and when the application becomes visible or receives focus, without adding polling or server push.

## User Stories

1. As an administrator, I want to start a Timer on a Step, so that I can record time against that work.
2. As an administrator, I want to start another Timer while one is already running, so that tracking new work does not interrupt existing tracking.
3. As an administrator, I want every previously running Timer to remain running when I start another Timer, so that overlapping work is recorded accurately.
4. As an administrator, I want to run as many Timers as my active work requires, so that the application does not impose an arbitrary concurrency limit.
5. As an administrator, I want starting or resuming a Timer that is already running to return it unchanged without duplicating, banking, or restarting its active segment, so that repeated actions do not distort recorded time.
6. As a person using Timers, I want each running Timer to accumulate elapsed time from its own lifecycle state, so that concurrent Timers can show different accurate durations.
7. As an administrator, I want to pause one running Timer without changing the others, so that I can stop tracking only the work I have paused.
8. As an administrator, I want a paused Timer to retain its accumulated time while other Timers continue, so that recorded work is preserved.
9. As an administrator, I want to resume one paused Timer without pausing or restarting any other Timer, so that I can continue exactly the work I selected.
10. As an administrator, I want to reset one Timer without changing any other Timer, so that correcting one record does not damage other records.
11. As a person using Timers, I want all running Timers and their accumulated durations restored after a reload, so that time tracking survives normal application use.
12. As a person using Timers, I want every running Timer to appear in the top-right application area, so that I can see all active work without searching through Projects and Steps.
13. As an administrator, I want every persisted running Timer to appear regardless of its Tab, Project visibility or archive state, soft-deleted Project state, or whether its Step row has been loaded, so that active tracking cannot become hidden or orphaned.
14. As a person using Timers, I want each top-right summary to identify its Project and Step using the existing work-context presentation, so that I can distinguish the running Timers.
15. As a person using Timers, I want every summary to show its own live elapsed time, so that each duration remains accurate at a glance.
16. As a person using Timers, I want every summary to retain the existing running highlight, so that all active Timers are visually unmistakable.
17. As a person using Timers, I want a newly started Timer to appear in the summary collection without a reload, so that the display immediately reflects active work.
18. As a person using Timers, I want pausing, stopping, resetting, or deleting a Timer to update or remove only its summary, so that the collection always reflects authoritative state.
19. As an administrator, I want each summary's quick controls to act on that summary's Timer, so that I cannot accidentally pause or resume different work.
20. As an administrator, I want summary controls to work without switching the selected Project or Tab, so that managing active work does not disrupt my current view.
21. As a person using Timers, I want summary order to remain stable while elapsed values update, so that cards do not move around as I read or use their controls.
22. As a person using Timers, I want no duplicate or stale summary entries and only running summaries while any Timer is running, so that the collection remains a trustworthy view of active work.
23. As a person using Timers, I want the most recently running Timer to remain as one Paused summary with Continue after the last Timer pauses, so that I retain the existing quick-Continue behavior; if there is no running or remembered paused Timer, I want the region to remain empty.
24. As a person using a mobile device, I want every running Timer summary to remain accessible within the responsive layout, so that concurrent tracking does not hide controls or obstruct navigation and content.
25. As a person with reduced-motion preferences, I want none of the running summaries to pulse or flash, so that the concurrent display remains accessible.
26. As a keyboard or assistive-technology user, I want each summary control to have an accessible identity that distinguishes its Project and Step, so that I can operate the correct Timer.
27. As a person using Timers, I want each running Timer to have its own Check-in schedule, so that one Timer's activity does not suppress or reset another Timer's Check-in.
28. As a person receiving a Check-in, I want the prompt to identify the associated Project and Step, so that I know which Timer needs confirmation.
29. As a person with several Check-ins due at similar times, I want each prompt retained and answered independently, so that one prompt cannot overwrite or silently answer another.
30. As a person who does not answer a Check-in before its grace period expires, I want only that Timer to pause, so that other active work continues to be tracked.
31. As a person responding to a Check-in, I want Continue Timer to continue only the identified Timer, so that all other Timer states and Check-in schedules remain unchanged.
32. As an administrator, I want Check-in disabled to apply only to the Timer on which it is set, so that other Timers can retain their normal Check-in protection.
33. As an administrator, I want enabling or disabling Check-in while one Timer is running not to restart another Timer's interval, so that each setting remains independent.
34. As a person resuming a Timer after its Check-in pause, I want away time tracked independently for that paused Timer and included or excluded according to the existing browser-global away-time preference, so that concurrent tracking neither changes away-time rules nor applies away time to the wrong Timer.
35. As a person receiving browser notifications, I want Continue Timer to act on the exact Timer named by that notification, so that simultaneous Timers cannot cause the wrong work to resume.
36. As a person using notification actions, I want Continue Timer to keep acting in the background without focusing, opening, or navigating the application, so that I can remain in my current program.
37. As a person clicking a stale notification, I want the action to do nothing rather than start or resume a different Timer, so that outdated prompts cannot change unrelated work.
38. As a person whose browser notifications are unavailable or denied, I want independent in-app Check-in handling to remain usable, so that multiple Timers do not bypass the existing fallback.
39. As a person using Timers, I want a Check-in-driven pause to update only the corresponding top-right summary, so that the visible collection stays synchronized with lifecycle changes.
40. As an administrator, I want a failed Timer operation to show an explicit error and restore authoritative Timer state without inventing or dropping other running Timers, so that I can trust the display after failures.
41. As an administrator, I want two Timer starts submitted close together to persist both running states, so that concurrent actions no longer compete for one global running slot.
42. As a person viewing Project or Tab totals, I want each Timer's accumulated time to remain included independently, so that enabling concurrency does not discard or overwrite recorded work and concurrent Timer-time remains additive rather than unioned wall-clock time.
43. As an administrator, I want existing Timer controls on Steps to retain their current interaction model, so that supporting concurrency does not require learning a new workflow.
44. As a person using only one Timer, I want its lifecycle, summary, Check-in, and notification behavior to remain familiar, so that the multiple-Timer enhancement does not regress the original workflow.
45. As a maintainer, I want external-behavior tests for concurrent lifecycle actions, summaries, Check-ins, and notifications, so that the application does not silently reintroduce singleton assumptions.
46. As an administrator returning to an already-open application view, I want its running-Timer collection refreshed when the document becomes visible or receives focus, so that I can recover from changes made in another view without introducing continuous polling.
47. As an administrator closing or hiding the application, I want the existing best-effort page-hide pause applied to every running Timer rather than only one selected Timer, so that concurrent Timers do not accidentally continue; Check-in disabled must not silently change this separate page-close rule.
48. As a person whose Timer was paused by Check-in while other Timers continue running, I want its pending Check-in and away-time state retained even though its card leaves the running-only summary collection, so that I can still resume or skip the correct Timer.
49. As a public viewer, I want existing authentication and read-only restrictions preserved, so that the application-wide running query does not expose new Timer data or editing controls.

## Implementation Decisions

- Replace the global single-running-Timer invariant with independent per-Timer lifecycle behavior. The existing Timer-to-Step association and Timer creation model remain unchanged; this feature does not introduce multiple concurrent Timer records for the same Step beyond what the current model already permits.
- Modify the Timer backend lifecycle route so start/resume changes only the requested Timer and leaves every other running Timer's banked elapsed time and active-segment start untouched. If the requested Timer is already running, start is idempotent: return the current record without banking time, replacing its active-segment start, or changing its running state.
- Keep pause/stop, reset, and delete scoped to their target Timer. Preserve authoritative persistence and atomic handling of each lifecycle request.
- Preserve the existing changed-record response envelope for lifecycle mutations. A successful start normally returns only the requested/current record. This array is not an application-wide running snapshot, so frontend reconciliation must merge changed records and must never remove unrelated running Timers that were absent from the response.
- Keep the existing SQLite record model. Its independent banked duration, running flag, active-segment start, per-Timer Check-in disabled setting, and non-unique running index already support concurrency; no schema migration is required.
- Add an authenticated application-wide running-Timer collection query on the existing Timer API resource. Return all and only persisted running Timers, regardless of Tab, mounted Step state, Project visibility/archive state, or soft-deleted Project state, together with Project and Step display context. Use deterministic active-segment-start then Timer-ID ordering and avoid one request per summary. Existing public-viewer restrictions remain unchanged.
- Replace the frontend's nullable running-Timer identity with a canonical running collection keyed by Timer ID. Populate and replace that collection from the running query on initial authenticated load and on document visibility/focus recovery. Merge records into loaded Step arrays where available, but do not make global discovery depend on those arrays or the normal Project response.
- Change optimistic start to affect only the requested Timer. Merge lifecycle responses into the canonical collection; stop, reset, and delete remove only their target. Failure recovery refreshes the complete authoritative running collection and reports an explicit error without dropping or inventing unrelated Timers.
- Extend the existing top-right summary region into a keyed collection wrapper around the existing single-Timer summary presentation. Reuse its live elapsed-time calculation, running treatment, admin controls, responsive classes, and reduced-motion behavior. Use query-supplied Project/Step context when loaded Project/Step arrays cannot supply it.
- Display running summaries in active-segment-start then Timer-ID order. Elapsed-time ticks must not reorder cards, and an unrelated Timer's lifecycle response must not change their relative order. Do not substitute an aggregate count or one selected Timer for the individual summaries.
- Preserve the existing paused-summary behavior only when no Timers remain running: show the most recently running Timer as one Paused summary with Continue. While any Timer is running, do not include paused cards. On a fresh load with neither a running Timer nor a remembered paused Timer, render no summary.
- Preserve the current responsive header approach while allowing the summary collection to wrap or scroll as needed. Every summary must remain reachable; do not cap the collection or hide overflow behind an aggregate-only indicator. Give every region and control an accessible name that distinguishes its Project and Step, and do not navigate or change the active Project or Tab when a control is used.
- Key every Check-in schedule, grace period, pending record, away counter, and notification by Timer identity. Starting, pausing, resetting, resuming, deleting, or changing Check-in disabled on one Timer cancels or schedules only that Timer's effects. Retain Check-in-paused pending records after those Timers leave the running collection.
- Preserve browser-global Check-in interval, enabled, and away-time preferences together with per-Timer Check-in disabled semantics. Track away time separately for each Check-in-paused Timer and apply it only to that Timer on resume. Queue coincident in-app Check-ins and present one modal at a time with Project/Step/Timer context; Resume and Skip act only on the identified pending Timer.
- Use Timer-specific notification tags and retain Timer identity in notification action data. Notification Continue resolves that exact Timer and is handled only by a client with the corresponding active or pending Check-in; it never falls back to the first or most recent running Timer. Stale or unowned actions are no-ops, and one Timer's notification cannot replace, dismiss, continue, or answer another's.
- Generalize the existing page-hide behavior to every running Timer using best-effort authenticated keepalive pause handling. This is the established page-close pause, not a Check-in grace-period pause; Check-in disabled does not exempt a Timer from page-hide pausing. No running Timer may be skipped merely because it was not selected or loaded into a Step row.
- Retain per-browser Check-in ownership and the existing service-worker client broadcast model. Initial-load plus visibility/focus refresh defines freshness; unattended already-open views may remain stale. Do not add polling, WebSockets, cross-tab leader election, or an exactly-once cross-client Check-in guarantee in this feature.
- Keep Project and Tab totals as the sum of every associated Timer's banked and active durations. Concurrent durations therefore contribute independently and may exceed wall-clock elapsed time; no interval-union or deduplication rule is introduced.
- Update the domain glossary and earlier Timer lifecycle documentation when implementing this feature so they no longer describe a global single-running-Timer invariant. Clarify the distinction between Check-in automatic pause and page-hide pause, and retain the earlier guarantees for authoritative reconciliation, failure handling, Check-in disabled, notification background behavior, and away-time preferences.

## Testing Decisions

- Good tests exercise externally observable behavior with controlled clocks, controlled HTTP responses, and controlled browser effects. Assert rendered summaries, accessible controls, API requests, returned/persisted Timer records, notification targets, visible errors, and final lifecycle state; do not assert private helper structure, internal maps, or component implementation details.
- Use the existing top-right running Timer summary component connected to the real Timer store as the primary frontend UI seam. Supply several Timers through the existing application state/API boundary and verify: all running Timers appear with distinct query-supplied Project/Step context; unloaded Step rows are not required; durations tick independently; pause/continue controls affect only their target; active-segment-start/ID ordering is stable; duplicate and stale entries disappear; the running-only and final-paused fallback rules hold; and empty, responsive, accessible-control, admin-gating, and reduced-motion behavior remain correct.
- Use the existing Timer store with mocked API responses for lifecycle and discovery behavior that belongs below the UI seam: optimistic and authoritative start leave other Timers unchanged; a one-record start response does not remove another running Timer; stop/reset/delete remove only their target; an application-wide snapshot discovers previously unloaded work and replaces stale running membership; visibility/focus refreshes reconcile state; failure recovery restores multiple canonical Timers and reports the error; and per-Timer display calculations advance independently. Do not add a parallel store or test-only selector.
- Test the existing Timer HTTP route and new running collection query with Vitest, Supertest, and the real in-memory SQLite schema. Cover: starting B leaves A's running state, banked time, and active-segment start untouched; simultaneous starts persist both; already-running start is idempotent without double-counting; stop/reset/delete affect only their target; failed start leaves existing Timers unchanged; changed-record responses retain their contract; and the running query requires authentication and returns all and only running Timers across Project visibility/archive/deletion states with context and deterministic order. Add focused Project and Tab total tests proving both active and banked concurrent durations are additive.
- Exercise the existing Check-in hook/manager and notification-effect seam with two or more running Timers. Cover independent intervals and grace periods; continuing one during grace not cancelling another's effects; one expired grace pausing only its Timer; queued and clearly identified simultaneous modals; pending records retained after leaving the running collection; Resume/Skip targeting; independent away-time accounting with the browser-global preference; per-Timer Check-in disabled; unique notification tags and exact Timer action routing; stale/unowned action no-op behavior; background continuation; and page-hide pausing every running Timer without a Check-in-disabled exemption. Avoid retesting unrelated single-Timer policy already covered elsewhere.
- Prior art is the existing running Timer summary component suite, Timer store lifecycle tests, Check-in tests with controlled time and browser effects, and backend Vitest/Supertest Timer route tests. Extend those seams and revise assertions that explicitly expect a second start to pause the first Timer or racing starts to leave one running Timer. No new end-to-end or cross-tab framework is required.
- Validation must use the repository test harness and build commands. The remote API server must not be replaced with a locally running development server.

## Out of Scope

- Global pause-all, resume-all, stop-all, reset-all, or other bulk Timer controls.
- A new Timer dashboard, reporting view, analytics, billing, rounding, or wall-clock-deduplicated Project totals.
- An aggregate-only top-right indicator, a redesigned Timer summary visual language, or a modal/drawer workflow for managing running Timers.
- Changes to Check-in interval values, grace-period duration, away-time product rules, or notification wording beyond the work context needed to distinguish Timers.
- Real-time push, polling, cross-tab leader election, exactly-once cross-client Check-in delivery, or synchronization beyond initial load, visibility/focus recovery, lifecycle responses, and failure reconciliation.
- A new database schema, Timer history system, or change to the existing Timer-to-Step creation model.
- Timer description editing, deletion, Project prioritization, Tab behavior, authentication, and deployment changes except for direct call-site compatibility.
- Unrelated UI redesign or general Timer refactors not required to remove singleton behavior.

## Further Notes

- This spec explicitly supersedes the global single-running-Timer rule in the domain glossary and the earlier Timer lifecycle spec. It does not supersede the other lifecycle, Check-in, reconciliation, accessibility, or notification guarantees in those documents.
- No ADR currently governs this area.
- The intended test seams are the existing summary component, Timer store, Check-in hook/manager, and Timer HTTP route. The application-wide running query extends the existing Timer API; no new test framework, browser automation stack, or parallel frontend state store is required.
- The API server is remote. Implementation follows the repository workflow of local edits, GitHub push, and GitHub Actions deployment; no local development API server is required.
