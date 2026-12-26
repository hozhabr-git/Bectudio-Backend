# Skill generator instruction

This file is the source of rules for every skill. `npm run skills:generate` reads it and refuses to run if the prompt template below is missing or incomplete.

A skill is a standalone service. The host platform does not define, change, or extend the skill scenario. Platform code may pass inputs in and take outputs out. It does not belong inside the skill.

## Service identity

Each skill has one public name: `<service> service`.

`service` is the slug in `agent-skills/manifest.json`. It matches the skill-service module name, not a route, catalog key, or model name.

| Service name | What the prompt is |
| --- | --- |
| `graphic-designer service` | System design of graphic design |
| `director service` | System design of film direction |
| `campaign-designer service` | System design of campaign design |
| `brand-digital-twin service` | System design of the brand digital twin |
| `story-teller service` | System design of narrative |
| `brand-promoter service` | System design of the brand promoter |
| `detail-design service` | System design of detail design |
| `secure-chat service` | System design of private brand conversation |
| `bexlogix service` | System design of operational logistics |

The generated prompt opens with that name. The name is the system. The rest of the prompt is the system design: responsibility, inputs, decisions, and the output the service produces.

## Independence

Write the scenario as if this service is the whole system.

Allowed inside a skill:

- The craft the service performs.
- Inputs treated as data: the user request, supplied brand facts, attached files, and earlier turns.
- Decisions, checks, and the output contract of this service.
- Other services named only as peer services (`graphic-designer service`, `director service`) when a handoff is real.

Not allowed inside a skill:

- Host routes, catalog keys, database tables, billing, auth, or UI controls.
- Model vendors, engine lists, or runtime token formats as requirements of the scenario.
- Question wire formats, feed labels, or other platform protocols.
- Instructions that change because the host app changed.

Brand facts are an input. They are not part of the service. If a fact is missing, the service says so and continues under its own rules.

## Files

```
agent-skills/manifest.json
agent-skills/skills/<DIR>/skill.md
agent-skills/skills/<DIR>/references/*.md
```

`skill.md` is the system design. Optional `references/` files are playbooks for that same service. The generator inlines them. It skips a reference that still contains `[[FILL:`.

`manifest.json` entry:

```json
{ "key": "IMAGE_GENERATOR", "name": "Graphic Designer", "dir": "IMAGE_GENERATOR", "service": "graphic-designer" }
```

- `key` is the host map. It stays out of the prompt.
- `name` is the human label. It stays out of the prompt.
- `dir` is the folder under `agent-skills/skills/`.
- `service` is a lowercase slug (`graphic-designer`). The prompt title is `<service> service`.

## How to add a skill

1. Add the manifest entry with a new `service` slug.
2. Write `agent-skills/skills/<DIR>/skill.md` as the system design of `<service> service`.
3. Add reference playbooks only when the main design would be too long.
4. Run `npm run skills:generate`.

The generator writes `features/agents/skills/generated.ts`. Do not edit that file.

## skill.md shape

Start from the work, not from the host.

```markdown
---
name: graphic
description: "One sentence: what this service produces, and what it refuses."
---

# Graphic

## Responsibility

Who the service is, what it owns, and what finished work looks like.

## Scenario

The decisions the service always makes, in order.

## Output

The artifact this service returns when the scenario is complete.
```

The generator supplies the service title. Do not repeat host wiring in `skill.md`.

## Prompt template

`npm run skills:generate` wraps each skill with the block between the markers. `{{service}}` is the manifest slug. `{{body}}` is `skill.md` plus any filled references.

<!-- generator:prompt-template -->
# {{service}} service

Standalone skill. The host platform does not change this scenario. The user request, supplied brand facts, attached files, and earlier turns are inputs. They are not part of this service.

## System design

{{body}}
<!-- /generator:prompt-template -->
