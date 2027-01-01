# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the GitHub label strings used in this repo.

| Canonical role | GitHub label | Meaning |
| --- | --- | --- |
| `needs-triage` | `needs-triage` | Maintainer needs to evaluate this issue |
| `needs-info` | `needs-info` | Waiting on reporter for more information |
| `ready-for-agent` | `ready-for-agent` | Fully specified, ready for an AFK agent |
| `ready-for-human` | `ready-for-human` | Requires human implementation |
| `wontfix` | `wontfix` | Will not be actioned |

When a skill mentions a role, apply the corresponding GitHub label with `gh issue edit <number> --add-label "<label>"`. Remove the previous triage label when moving between roles.

Do not record triage state in local `Status:` lines; GitHub labels are canonical.
