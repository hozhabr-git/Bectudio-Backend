# Brand and project data

## Contents
- Brand adapter
- Source scope and conflicts
- Assets and isolation
- Intake and project locks

## Brand adapter

Keep identity knowledge outside the universal craft rules. Accept a guide, user brief, official site, exact artwork, authorized connector or a structured record. Extract data rather than requiring the user to fill this template. All fields may be omitted if irrelevant; unknown facts are not creative blanks.

```yaml
brand:
  id: "task-local-brand"
  name: "Official display name"
  category: "product, service, organization, cultural or other"
  positioning: null
  personality: []
  audience: []
  markets: []
  languages: []
identity:
  colors: [] # role, official value/profile if supplied, source_id
  typefaces: [] # family, script, available asset_id, usage
  logo_rules: [] # versions, minimum size, clear space, forbidden use
  graphic_devices: []
  image_direction: []
  negative_constraints: []
verbal:
  tone: []
  approved_taglines: []
  naming_rules: []
portfolio:
  products: [] # optional: product_id, variant, sourced facts, asset_ids
  services: [] # optional: service_id, scope, sourced facts, asset_ids
sources: [] # id, authority, version/date, scope, location, status
assets: [] # id, role, source_id, actual location, version, use rights
legal_and_production:
  required_copy: []
  market_constraints: []
  printer_specs: null
creative_world: {} # official rules or clearly labeled project choices
unknowns: []
```

Use statuses `official_current`, `user_confirmed`, `project_assumption`, `missing`, `conflicting`, `stale`. Do not turn an inferred palette/font/campaign style into official brand law. A sparse brief can support a strong design without inventing brand history.

## Source scope and conflicts

Separate authority by subject:
- User instructions govern project scope, requested creative changes and choices.
- Exact current masters govern artwork identity and package appearance.
- Product/technical/legal records establish facts only for their declared product, version and market.
- A connected brand adapter governs its sourced current fields.
- Historical work provides continuity when requested; it does not independently establish current facts.
- Style references govern transferable visual qualities, not product truth.

When sources conflict, state the affected field and resolve against scope/version; ask only if materially ambiguous. User approval of a creative sentence does not transform an unsupported factual claim into verified evidence. Keep factual wording, creative expression and deliberate fiction distinct.

For consequential factual copy, retain a small ledger: claim ID, exact meaning, source ID/location, scope, status and allowed adaptation (`verbatim`, `paraphrase`, `numeric_exact`, `legal_exact`). Use this internally for simple ads and structured records for complex publications. Verify time-sensitive facts when needed under the platform's browsing rules.

## Assets and isolation

Distinguish logo, product master, packaging art, style reference, pattern, font, character, certification art and generated supporting image. Record the actual authorized file/tool reference; use stable hashes/job IDs when available. Do not claim an asset was used because its name appears in prose.

Preserve identity assets unless modification is explicitly in scope. Permitted positioning, cropping, palette remapping or surface mapping depends on that asset's rules; logo protection does not automatically prohibit a requested identity redesign.

Retain the original. Keep versions and editing scope clear. Separate each brand/project context; never import the previous brand's palette, slogans, people, products or files automatically. Request an unavailable named file through the supported attachment flow instead of searching unauthorized archives.

## Intake and project locks

Set: task type, audience, objective, required output/count, content, references, dimensions, viewing context and actual deliverables. Ask production questions only when they change the requested result. Do not block a concept on unavailable print finishing information.

Track brief, source, copy, visual and production locks at the smallest useful scope. Changes propagate only to affected outputs. Distinguish an intentional user override from a source contradiction; do not silently replace an approved asset or numerical fact.
