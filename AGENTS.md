# Agent Notes

## CRITICAL

### WORKFLOW

- Create and edit files LOCALLY on an integration branch.
- After the first ticket merge, push the integration branch to GitHub and open a draft PR linking its spec and tickets. Keep the branch pushed as later work merges.
- After review, mark the PR ready. Merging to `main` triggers Actions deployment to the front and back ends.


### SERVER

- The API server is REMOTE
- There is NO local server and NEVER will be! WE ARE NOT RUNNING DEVELOPMENT SERVER LOCALLY!

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues in `mgreenhough/Project_Tracker`; use the `gh` CLI and native sub-issue/blocking relationships. Legacy `.scratch/` files are migration sources, not the active tracker. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the GitHub labels `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repo with root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
