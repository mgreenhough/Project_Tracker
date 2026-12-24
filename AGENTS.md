# Agent Notes

## CRITICAL

### WORKFLOW

- Create and edit files LOCALLY > Push to github > Actions deploy code to front and back ends!


### SERVER

- The API server is REMOTE
- There is NO local server and NEVER will be! WE ARE NOT RUNNING DEVELOPMENT SERVER LOCALLY!

## Agent skills

### Issue tracker

Issues and specs live as Markdown files under `.scratch/`; point agents to the project-relative file path. See `docs/agents/issue-tracker.md`.

### Triage labels

Record triage state with a `Status:` line using `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, or `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repo with root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
