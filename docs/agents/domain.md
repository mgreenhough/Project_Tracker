# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- `GLOSSARY.md` at the repo root, or `GLOSSARY-MAP.md` at the repo root if it exists; it points at one `GLOSSARY.md` per context.
- `docs/adr/` for decisions that touch the area being changed.

If these files do not exist, proceed silently. Do not flag their absence or suggest creating them upfront; `/domain-modeling` creates them lazily when terms or decisions are resolved.

## File structure

This is a single-context repo: root `GLOSSARY.md` and `docs/adr/`.

## Use the glossary's vocabulary

Use terms as defined in `GLOSSARY.md` for issue titles, refactors, hypotheses, and tests. Do not replace defined terms with synonyms.

## Flag ADR conflicts

If a proposal contradicts an existing ADR, state that explicitly rather than silently overriding it.
