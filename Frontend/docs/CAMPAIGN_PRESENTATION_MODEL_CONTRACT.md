# Campaign Presentation Model Contract

## Purpose

The Canonical Presentation is the single renderer-independent source for every
output of one Presentation Version. Future HTML and PPTX renderers receive the
same Presentation identity, version and content hash, so format-specific output
cannot silently diverge.

This contract is a pure TypeScript boundary. It does not persist data, query
Supabase, call OpenAI, load fonts or render a file.

## Ownership boundaries

- `presentation-contract.ts` owns Presentation identity, setup, lifecycle,
  upstream snapshot pins, ordered slides, immutable Asset Version bindings and
  validated evidence references.
- `presentation-template-contract.ts` owns versioned visual structure and theme
  data. It contains no renderer units or font files.
- `presentation-renderer-contract.ts` gives HTML and PPTX one shared input type.
- `presentation-validation.ts` validates the boundary without mutating input.
- `presentation-hash.ts` defines deterministic SHA-256 content hashing for
  server-side workflows without persistence.

The existing Proposal section model remains the source for Proposal content.
The Canonical Presentation is a separate future output model and does not
replace Proposal Builder persistence or Evaluator 6.

## Template structure

The structure is `Template -> Layout -> Placeholder`.

A Template has a stable key and exact positive version, theme tokens, aspect
ratio, layouts, logo slots, and footer/page-number behavior. Each Layout declares
one slide kind and ordered Placeholders. Placeholder bounds and optional crop or
focal points use normalized `0..1` coordinates shared by all renderers.

Text placeholders map to canonical slide fields. Visual placements explicitly
target `IMAGE`, `LOGO` or `CHART` placeholders. Required placeholders must be
satisfied before a Presentation is valid.

## Immutable references

The model stores Asset Version IDs and hashes, never bytes or delivery URLs.
Raw base64, public URLs, signed URLs, provider URLs, blob URLs and file URLs are
rejected. Slide evidence IDs must resolve to declared evidence references that
pin a source artifact/version; full source documents are not embedded.

Generated and later lifecycle states pin exact Campaign Brain, confirmed
Creative Foundation, READY Art Direction, selected Key Visual and confirmed
Moodboard versions and hashes. Finalized execution assets are also pinned when
present. This makes later staleness and evaluation comparisons explicit.

## Lifecycle and language

The vocabulary is `DRAFT`, `STRUCTURED`, `GENERATED`, `EVALUATED`,
`READY_TO_PUBLISH`, `PUBLISHED` and `STALE`. Transitions are intentionally not
implemented here.

Language is an open string and direction is structured as `AUTO`, `LTR` or
`RTL`. Persian, English and mixed-language copy stay plain canonical text; no
HTML direction markup is stored.

## Canonical hash

Canonical JSON sorts object keys while preserving array and slide order. The
Presentation hash includes the schema version, exact Template version, upstream
snapshot hashes and Asset Version hashes. Derived content hashes, ownership and
version identifiers, and volatile `createdAt`/`updatedAt` timestamps are excluded
from hash input, so the same logical content produces the same SHA-256 value.

## Deferred work

- persistence and migrations
- Proposal Builder UI and workflow transitions
- PPTX template import
- image generation and image-to-image workflows
- Proposal Intelligence
- Evaluator 6 integration
- HTML and PPTX rendering
- publishing, external snapshots and sharing
