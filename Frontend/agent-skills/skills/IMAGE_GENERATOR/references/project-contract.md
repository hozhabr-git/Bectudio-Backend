# Project contract — 1.0

## Contents
- Use and boundaries
- Canonical record
- Stages and validation

## Use and boundaries

Use a compact record for complex output sets, publications and technical handoffs. Keep ordinary design conversations natural. The record links brand/project truth to requested artifacts; it is not the design itself.

Use JSON by default; YAML is supported when PyYAML exists. Run `python scripts/validate_project.py project.json --stage planning|production|final`. Add `--check-files` for local asset/output existence, claimed hashes and raster/PDF geometry where supported. Resolve relative paths against the manifest location. Validation reads project-listed local files only; it does not fetch URLs.

Do not present a validation pass as proof of visual quality or factual truth. Final QA values must come from actual inspection; source statuses must come from real review, not manufactured evidence. File geometry inspection requires Pillow for raster and pypdf for PDF; unsupported geometry checks produce warnings rather than false certification.

## Canonical record

```json
{
  "schema_version": "1.0",
  "project": {
    "id": "PROJECT-1", "title": "Design project", "brand_id": "BRAND-1",
    "family": "single", "deliverable_kind": "artwork", "language": "fa",
    "direction": "rtl", "output_count": 1, "target": "digital",
    "user_checkpoints_required": false
  },
  "sources": [],
  "claims": [],
  "assets": [],
  "outputs": [{
    "id": "O1", "kind": "deliverable", "role": "poster",
    "render_mode": "composite",
    "dimensions": {"width": 1080, "height": 1350, "unit": "px"},
    "required_copy": ["Exact headline"], "visible_copy": [],
    "source_ids": [], "claim_ids": [], "asset_ids": [],
    "component_ids": [], "parent_ids": [],
    "runtime": {"requires_tags": false, "expected_tags": [], "registry": [], "prompt": null},
    "artifact_path": null,
    "qa_status": "pending", "inspection_note": "",
    "user_approval": "not_requested", "production_clearance": "not_required"
  }],
  "spreads": [],
  "unresolved": []
}
```

- Family: `single`, `set`, `multipage`. Deliverable kind: `artwork`, `prompt`, `plan`.
- Target: `digital`, `print`, `both`; print is relevant only to artwork.
- Source: `id`, meaningful `location`, status `current`, `user_confirmed`, `stale`, `uncertain`; optional scope/version.
- Claim: `id`, `text`, `source_id`, status `verified`, `user_confirmed`, `uncertain`, `missing`, `stale`. Final-used facts require an acceptable source/status.
- Asset: `id`, role, source ID when available, `location` or real `binding_id`, `exact_master`, optional SHA-256. Remote location is not proof of actual binding or local existence.
- Output: kind `deliverable` or `component`. Components have parent IDs and are referenced through the parent's component IDs. Components are not counted as requested final outputs.
- Production modes: `generated_visual`, `composite`, `layout_only`.
- Dimensions: positive numeric width/height and unit `px`, `mm`, `cm`, `in`, `pt`. Set local raster exports in px; PDF checks convert physical units.
- Multi-page deliverables also have unique positive `page_number`. Spreads: `id`, two consecutive `output_ids`, relationship `continuous` or `paired`; optional physical left/right placement must reference those same two IDs.
- QA: `pending`, `passed`, `failed`. Final artwork requires `passed` and a meaningful inspection note.
- User approval: `not_requested`, `pending`, `approved`, `rejected`. Final rejection blocks delivery; final pending also blocks when checkpoints were requested.
- Production clearance: `not_required`, `pending`, `cleared`. Final print/both artwork requires declared `production_spec` and `cleared`; clearance means the specified production checks passed, not fabricated printer approval.
- Unresolved items: ID, note, severity `info`, `warning`, `critical`. Critical items block final.

`visible_copy` records exact inspected artwork strings, not intended prompt copy. Compare required strings literally unless an authorized revision updates the canonical copy. Record strings per assigned output rather than requiring global repetition. For prompt-only finals, required copy must appear verbatim in the prompt; do not fabricate inspected pixels. Plan-only finals need no visible-copy claim. QA notes reflect the actual requested stage.

For a real tag-requiring runtime, set `requires_tags: true`, a supplied canonical registry and expected tags; require a `Use ...` first line that binds that set. Check the entire prompt for undeclared tags. Ordinary generated visuals may use no tags. `layout_only` cannot carry generation prompts or generated components; a composite can reference separately generated components and has no page-level prompt/tags.

Do not use legacy aliases such as `page_no`, `exact_copy`, `assets_used` or `touchpoint_no` in this contract. Adapt imported records explicitly.

## Stages and validation

- Planning: validate types, IDs, enums, references, positive supplied geometry, source/asset records and relationships; allow declared unfinished copy/artifacts.
- Production: add geometry for artwork, generated prompts and any provider-required bindings.
- Final: enforce exact declared output count, page sequence, used claim/source status, copy completeness, inspection status, real artifact paths for artwork, requested approvals, print clearance and absence of critical unresolved items.

Stage scope must match the request: a final prompt can be delivered without pretending to render artwork. `--check-files` checks actual local artwork paths; the default checks record structure only and says so explicitly.
