# Issue tracker: Local Markdown

Issues and specs for this repo live as Markdown files in `.scratch/`. The local files are the source of truth; GitHub Issues are not used for project tracking.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The feature spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`; do not combine tickets into one file.
- Triage state is recorded as a `Status:` line near the top of each issue file, using the role strings in `triage-labels.md`.
- Comments and conversation history append to the bottom of the file under a `## Comments` heading.
- To direct an agent to work, give it the project-relative path to the relevant spec or issue file.

## When a skill says “publish to the issue tracker”

Create a Markdown file under `.scratch/<feature-slug>/`, creating the feature directory if needed. Specs go in `spec.md`; implementation tickets go in the `issues/` subdirectory.

## When a skill says “fetch the relevant ticket”

Read the referenced local file. The user will normally provide its path or issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The map is `.scratch/<effort>/map.md` with Notes / Decisions-so-far / Fog; each child decision is a separate file under `.scratch/<effort>/issues/`.

- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`; a `Type:` line records `research`/`prototype`/`grilling`/`task`, and a `Status:` line records `claimed`/`resolved`.
- **Blocking**: use a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every listed file is `resolved`.
- **Frontier**: scan the issues directory for open, unblocked, unclaimed files; first by number wins.
- **Claim**: set `Status: claimed` and save before starting work.
- **Resolve**: append the answer under `## Answer`, set `Status: resolved`, then append a context pointer to the map's Decisions-so-far.
