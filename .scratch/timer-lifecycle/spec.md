# Make Timer transitions consistent and honor Check-in settings

Status: ready-for-agent
Category: enhancement

> **Superseded in part (2026-12-30):** Every ticket in `.scratch/multiple-concurrent-timers/issues/` is authoritative wherever this spec or its outstanding tickets conflict with or duplicate concurrent-Timer work. This includes the global single-running-Timer invariant, automatic pausing when another Timer starts, single-running outcomes from concurrent starts, and tests asserting those behaviors.
>
> The independent elapsed-time and lifecycle-identity refactors in tickets 01 and 02 are also superseded: those tickets are marked `wontfix` for independent implementation, and their useful target-scoped goals are incorporated into concurrent-Timer ticket 01. Ticket 03, repairing Tab-test authentication, is independent and is not superseded.
>
> Non-conflicting lifecycle reconciliation, failure recovery, Check-in, notification, and away-time requirements remain in force alongside the newer spec. Superseded clauses are retained only as implementation history.

Migrated from GitHub issue #1. This local spec records the original lifecycle work and its implementation history, subject to the supersession notice above.

## Problem Statement

People using Timers can see inconsistent state when the frontend and backend each apply lifecycle transitions but a failed or delayed response leaves the frontend showing state that does not match persisted state. Each lifecycle transition must remain target-scoped and preserve every other Timer's independent running state and elapsed time.

The per-Timer Check-in disabled setting is presented as allowing a Timer to run continuously, but Check-in behavior does not currently honor that setting. Check-in timing, grace-period state, preferences, browser notifications/storage, and Timer coordination are difficult to exercise through focused tests, and the frontend has no test runner.

## Solution

Make the backend the canonical owner of independent per-Timer lifecycle state. Perform each start transition atomically, leave other running Timers untouched, and return the requested/current record. Keep the existing caller-facing Timer store and Check-in hook seams, but deepen their implementations so the frontend merges authoritative results without dropping unrelated running Timers, reports failures, and Check-in behavior honors the per-Timer setting.

Move Check-in policy, preferences, and browser effects into a focused module coordinated by the existing hook. Add minimal frontend Vitest support and focused frontend/backend tests that exercise the agreed behavior through the existing seams.

## User Stories

1. As an administrator, I want to start a Timer on a Step, so that time tracking begins for the work I selected.
2. As an administrator, I want starting a Timer to leave every other running Timer active, so that overlapping work can be recorded independently.
3. As a person using Timers, I want every previously running Timer's banked elapsed time and active-segment start preserved when another Timer starts, so that recorded work is not lost or restarted.
4. As a person using Timers, I want the newly started Timer merged into frontend state without removing unrelated running Timers, so that the view matches the persisted state.
5. As a person using Timers, I want each backend start to be atomic and target-scoped, so that concurrent starts persist every requested running Timer.
6. As an administrator, I want to stop a running Timer and preserve its elapsed time, so that I can pause work without losing the recorded duration.
7. As an administrator, I want to reset a Timer and stop it, so that I can restart time tracking from zero.
8. As a person using Timers, I want the frontend to reconcile lifecycle changes from the backend's returned Timer records, so that all affected Timer state is updated after a successful operation.
9. As a person using Timers, I want the frontend to refresh authoritative Timer state and show an explicit error when a lifecycle operation fails, so that I know the operation did not complete as expected and do not rely on stale optimistic state.
10. As an administrator, I want to keep editing Timer descriptions and other non-lifecycle details, so that improving lifecycle handling does not remove existing Timer management behavior.
11. As a person using a Timer, I want Check-in preferences to persist, so that my selected Check-in interval and away-time preference remain in effect.
12. As a person using a Timer, I want a Check-in prompt after the configured interval, so that I can confirm that the Timer still reflects active work.
13. As a person using a Timer, I want a grace period after a Check-in prompt, so that I have time to respond before the Timer pauses.
14. As a person using a Timer, I want the Timer to pause when I do not respond before the grace period expires, so that unattended time is not silently counted as active work.
15. As a person using a Timer, I want clicking the Check-in notification to cancel the pending pause and schedule the next Check-in interval, so that responding keeps my Timer running.
16. As a person whose Timer was paused by Check-in, I want to resume it, so that I can continue tracking work after returning.
17. As a person resuming after a Check-in pause, I want away time included only when I enabled that preference, so that recorded time follows my preference.
18. As a person whose Timer was paused by Check-in, I want to skip the prompt and leave the Timer paused, so that I can acknowledge the interruption without restarting work tracking.
19. As an administrator, I want a Timer with Check-in disabled to skip Check-in prompts and automatic pauses, so that it can run continuously.
20. As an administrator, I want disabling Check-in during a running Timer to cancel pending Check-in notifications and timers immediately, so that the setting takes effect without waiting for another cycle.
21. As an administrator, I want re-enabling Check-in on a running Timer to start a fresh interval, so that the Timer gets a full interval before its next prompt.
22. As a person whose Timer has already paused after a Check-in, I want changing its Check-in disabled setting not to resume it automatically, so that resuming remains an explicit choice.
23. As a person viewing Timers in another open browser, I want that view to reflect authoritative state when it next loads or reloads, so that I can recover from stale state without requiring new push or polling behavior.
24. As a maintainer, I want focused tests to cover Timer lifecycle reconciliation and Check-in cycles, so that future changes preserve these user-visible guarantees.

## Implementation Decisions

- Keep the existing `useTimerStore` actions as the caller-facing Timer lifecycle interface. Deepen their implementation for start, stop, reset, elapsed-time transitions, optimistic updates, authoritative reconciliation, and failure recovery.
- Keep the existing `useCheckIn` hook as the caller-facing Check-in interface. Delegate Check-in policy, preference persistence, and browser effects to a focused in-process module behind that hook.
- The backend owns canonical independent per-Timer lifecycle state. A start operation atomically starts only the requested Timer, leaves all others untouched, and is an idempotent no-op when that Timer is already running.
- A successful start operation returns the requested/current Timer record. The frontend merges all returned records into loaded Timer state and its canonical running collection without treating the response as an application-wide snapshot; no cross-browser push or polling is added.
- On a failed lifecycle operation, the frontend refreshes authoritative Timer state and surfaces an explicit error instead of treating an optimistic snapshot as canonical.
- `Check-in disabled` is a per-Timer behavior, not a cosmetic setting. When enabled it suppresses Check-in prompts and their automatic pause. A change while running takes effect immediately: disabling cancels pending Check-in effects, and re-enabling begins a fresh interval. A Timer already paused remains paused until the person chooses resume or skip; a new interval begins only once it is running again.
- Preserve the existing Check-in interval and grace-period rules, notification-click behavior, resume/skip choices, and optional away-time inclusion.
- Keep Timer creation, description editing, deletion, and Project totals outside the lifecycle deepening unless implementation proves a direct dependency is necessary.
- Add minimal frontend Vitest support. Use the existing backend Vitest and Supertest setup for Timer route tests.
- No database schema change is specified; the persistent transition must be atomic.

## Testing Decisions

- Good tests exercise externally observable Timer and Check-in behavior through the existing interfaces, and assert returned/persisted Timer state, visible errors, and Check-in outcomes rather than private helper structure.
- Test Timer lifecycle behavior through `useTimerStore` actions with controlled persistence responses: starting a second Timer preserves the first and merges the returned record; stop and reset preserve their expected target-scoped elapsed-time behavior; a failed mutation refreshes canonical state and reports an error.
- Test the Timer HTTP route through its existing request seam with Vitest and Supertest: each start transition is atomic, concurrent starts retain every requested running Timer, already-running starts are idempotent, and the response contains the requested/current record.
- Test Check-in behavior through the `useCheckIn` seam using a controlled clock and browser effects: the configured interval and grace period, notification click, pause, resume with and without away time, skip remaining paused, and preference persistence.
- Test `Check-in disabled` both before and during a running Check-in cycle: no prompt or automatic pause while disabled; disabling cancels pending effects; re-enabling starts a fresh interval; and changing the setting does not silently resume an already-paused Timer.
- Prior art: the backend already uses Vitest and Supertest for route tests, including tab behavior. There are no Timer route tests yet, and the frontend currently has no test runner.

## Out of Scope

- Real-time synchronization of Timer state across browsers; other views update on their next load or reload.
- Timer creation, description editing, deletion, and Project-total calculation, except for directly dependent call-site consistency.
- Redesign of the Timer row's visual presentation or unrelated UI behavior.
- Changes to the Check-in interval, grace period, notification wording, or away-time product rules beyond honoring `Check-in disabled` as described.
- Unrelated authentication, deployment, or project-management changes.

## Further Notes

- The project has a remote API server and does not run the development API server locally. Validate backend behavior through the test harness; deployment follows the repository's existing GitHub Actions workflow.
- The domain glossary defines Timer, Check-in, and Check-in disabled. No ADR currently governs this area.

## Comments

### 2026-12-24 - Implementation and review

- Implemented and pushed in commit `1cdec06` (`Implement Timer lifecycle and Check-in behavior`). GitHub Actions deployment run: https://github.com/mgreenhough/Project_Tracker/actions/runs/51495266100 (in progress when checked).
- Standards review found no documented-standard violations. It noted two judgment-call smells: elapsed-time arithmetic appears in both frontend and backend lifecycle code, and Timer ID/Step ID parameters recur across store actions.
- The review raised a concern that disabling Check-in after a Timer is already paused leaves the pending Check-in state. This was not changed: the Timer must remain paused and the pending state provides the explicit resume/skip choices required by the spec.
- Spec review initially found missing concurrent-start and stop/reset coverage. Added those tests, plus tests for preference persistence, away-time inclusion/exclusion, notification click, skip, and disabling Check-in on a paused Timer. Also fixed resume ordering so away time is persisted before starting the Timer.
- Validation: frontend tests 12/12 pass; frontend build passes; Timer route tests 3/3 pass; backend build passes. The full backend suite still has 7 distinct pre-existing Tab-auth failures (401 responses), each also executed from compiled `dist` tests.
