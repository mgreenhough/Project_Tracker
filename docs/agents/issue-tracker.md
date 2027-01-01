# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in `mgreenhough/Project_Tracker`. Use the `gh` CLI for all operations.

Legacy `.scratch/` files are read-only migration sources. Do not create or update tickets there; GitHub is the source of truth.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body-file <file>`.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards.
- **Blocking**: use GitHub's native issue dependencies. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>`.
- **Count open blockers**: `gh issue view <n> --json blockedBy --jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`. Zero means startable.
- **Comment on an issue**: `gh issue comment <number> --body-file <file>`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: post the explanation with `gh issue comment <number> --body-file <file>`, then `gh issue close <number>`.

Infer the repo from `git remote -v`; `gh` does this automatically inside the clone. Before creating issues, verify the target with `gh repo view --json nameWithOwner`.

## Spec implementation and pull requests

**Implementation work closes through PRs: yes.**

For a spec with implementation tickets:

1. Create one integration branch from `main`.
2. After the first ticket merge, push the integration branch to `origin`.
3. Open a draft PR targeting `main` with `gh pr create --draft --base main --head <integration-branch> --title "..." --body-file <file>`. Mark it as closing the spec and its implementation tickets.
4. Push subsequent integration merges so the draft PR remains current.
5. After all tickets and review findings are resolved, mark the PR ready with `gh pr ready <number>`. Do not separately close issues that the PR will close on merge.

## Pull requests as a triage surface

**PRs as a request surface: no.**

When set to `yes`, external PRs run through the same labels and states as issues using the `gh pr` equivalents.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it using `gh issue view` as above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue, labelled `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, assign it to the driving dev.
- **Blocking**: use native issue dependencies as above.
- **Frontier query**: list the map's open children, drop any with an open blocker or assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`.
- **Resolve**: comment with the answer, close the issue, then append a context pointer to the map's Decisions-so-far.
