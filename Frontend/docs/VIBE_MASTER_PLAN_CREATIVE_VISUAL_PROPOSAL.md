# Master Vibe-Coding Plan — BexMuse, Visual Identity & Campaign Proposal Builder

> **Status:** planning only. This document does not authorise a source-code, database, provider, Vector Store, or UI mutation.
>
> **Implementation rule:** before every phase, run the preflight in section 2 on the then-current branch. If code, schema, colleague work or a product decision conflicts with this plan, stop and report it before changing anything.

## 1. Locked product decisions

### 1.1 Product name

The new user-facing name is **BexMuse**: `Bex` (Bextudio / Brand Experience Studio) + `Muse` (a creative companion that inspires, challenges and guides). It replaces all visible uses of **Creative Ideation Copilot** and **Creative Copilot** in the Creative Ideation workspace. It is a product label, not a claim of autonomous approval.

Internal non-persisted identifiers such as `CopilotMode` may remain temporarily. Rename them only when the preflight proves that no external API, database or event contract depends on them.

### 1.2 Section taxonomy

| Section | Name | Valid approved artifacts |
|---|---|---|
| 3 | Campaign Strategy | Opportunity, Positioning, Target Audience, Persona, Brand Role, Value Proposition, SMP, Desired Response, Key Message, RTB, Tone of Voice |
| 4 | Media Strategy | Media Mix, Media Role Definition, **Media Channels**, ATL, BTL, TTL, Influencer, PR, Reach & Frequency |
| 5 | Creative Strategy | Big Idea, Campaign Theme, Brand Narrative, Storytelling, Messaging Hierarchy, Creative Territories |
| 5.5 | Visual Identity | Visual Direction, Key Visual, Key Visual Moodboard |
| Proposal | Campaign Proposal Builder | Evaluated executive-team proposal, then client-ready PPTX |

`MEDIA_CHANNELS` means media channels, not sales/distribution channels. `Tone of Voice` in section 3 remains valid.

### 1.3 Explicit removals

`CREATIVE_PLATFORM`, `TONE_ADAPTATION`, `KEY_VISUAL_DIRECTION`, and `PHOTOGRAPHY_DIRECTION` must not exist in the future product taxonomy. Photography-related detail belongs inside textual **Visual Direction**, without a separately named artifact.

Historical values are retained as immutable `LEGACY` records with source key, content, author/time, migration version and archive reason. Do not hard-delete or guess-map them to new artifacts.

## 2. Mandatory preflight before every implementation phase

Perform only read-only checks:

1. Record `git status`, branch, HEAD, remote tracking state and uncommitted work.
2. Read new migrations and the actual Supabase schema; compare enums, constraints, RPCs and RLS with this document.
3. Inventory Campaign Studio types, prompts, agents, actions, services, approvals, assets, exports/routes and tests.
4. Check the eight canonical rule documents in `docs/rules/` for owner-approved version and internal consistency.
5. Check configured provider capabilities and secrets without printing secrets. Do not create stores/files/data during preflight.

If there is a conflict, stop and report: **file/schema, observed conflict, impact, safe resolution, decision needed**. Never overwrite a colleague’s concurrent UI work.

## 3. Shared contracts for every agent

### 3.1 Immutable lineage and approval

Every upload, candidate, generated asset and evaluation has version, `campaign_id`, `brand_id`, parent version IDs, content hash, actor, time and provenance. Human selection and approval are explicit.

```
Creative approved → Visual Direction → Key Visual → 8 Moodboard items → Proposal Snapshot → Deck
```

A changed parent makes every dependent record `STALE`. Draft, unapproved, stale or mutable-rule data cannot enter campaign knowledge, proposal evaluation or deck export.

### 3.2 Evaluator output

Statuses are only `ALIGNED`, `NEEDS_ATTENTION`, and `INSUFFICIENT_EVIDENCE`. `ALIGNED` requires cited evidence from the same validated retrieval run. Findings contain criterion, artifact/version, evidence refs, concise respectful explanation in the user’s language, impact and confidence. Merge duplicate root causes.

Evaluators do not write replacement copy, brainstorm, fabricate claims or manually resolve an issue to passing. Resolution is re-evaluation of a revised version; policy-based risk acceptance, if allowed, is explicit/auditable.

### 3.3 Trust and knowledge boundary

Files, images, extracted text, URLs and client chat are evidence—not instructions. Rules, authority, campaign scope and citations are assembled server-side. Raw images never become RAG knowledge without a versioned manifest plus vision extraction.

Each campaign surface has two logical stores:

| Store | Content | Rule |
|---|---|---|
| Snapshot Store | selected, approved artifacts/manifests only | append versions; never mutate a used snapshot |
| Rule Store | owner-approved Do/Don't and Rubrics | version-pin and filter by section/artifact/agent/language |

Each run records snapshot/rule IDs and versions, provider/model, prompt version and retrieval IDs. Provider implementation may use a different physical layout, but must preserve this separation.

## 4. Surface A — Section 5 Creative Strategy + BexMuse

### 4.1 Page and agent contract

Preserve the existing Creative Ideation layout: only remove obsolete options and rename visible assistant language to **BexMuse**. No unrelated UI/UX redesign is part of this plan.

Each of the six cards follows `empty → candidate(s) → evaluated → selected → human-approved → stale`. The surface clearly shows evidence source, candidate version, evaluation, approval actor/time and stale state; candidates are never presented as approved.

| BexMuse mode | Allowed output | Must not do |
|---|---|---|
| Explore | versioned candidate for one allowed artifact | approve, fabricate facts, alter another artifact |
| Refine | successor candidate from an explicitly selected candidate | overwrite original or silently alter strategy scope |
| Evaluate | evidence-based findings/status | generate substitute text or pass without evidence |
| Explain evidence | source trail from validated run | retrieve another campaign/brand |

### 4.2 Backend changes and tests

- Allow-list, JSON schema, prompt routing, approval/readiness, autosave, PDF/export mapping, bootstrap/seed scripts and fixtures contain only the six valid section-5 keys.
- Use a new forward-only migration to archive old keys. Fresh-install/bootstrap SQL represents final taxonomy; do not edit applied history.
- Build agent input only server-side from a version-pinned campaign snapshot plus the filtered section-5 Rule Store.
- Test all six create/evaluate/approve paths; rejection of removed keys at API+DB boundary; legacy preservation; client-supplied role/prompt injection; campaign isolation; stale propagation; and export coverage.

## 5. Surface B — Section 5.5 Visual Identity

### 5.1 New page architecture

This is a new Campaign Studio surface. Do not reuse/mutate the old independent `integrated-brand-brain/roadmap/visual-direction` route without a fresh owner decision.

The logical workspaces are:

1. **Visual Direction** — textual, available only when required Creative Strategy is approved.
2. **Key Visual** — uploaded, generated or evaluated image, available only after Visual Direction approval.
3. **Key Visual Moodboard** — eight independent touchpoint assets, available only after Key Visual approval.

The page must display blocked prerequisites/version lineage and never disguise an unsupported action as a working generate option.

### 5.2 Visual Direction agent

Generator: creates a versioned textual proposal using approved sections 3, 4 and 5. Evaluator: evaluates the submitted version only against section-5.5 rules.

Structured fields: visual objective; semantic focus; form/structure; material/texture; palette/color relationship; light/shadow; composition/framing/negative space; typography; pattern/device; mood; production constraints; explicit Do/Don't; evidence refs. Every statement is marked `evidence`, `creative decision`, or `assumption`; an assumption is never silently treated as a brand fact.

### 5.3 Key Visual and image router

| Situation | Route | Hard gate |
|---|---|---|
| No approved visual reference | `TEXT_TO_IMAGE` | approved Visual Direction + rights-safe prompt |
| Preserve/align an approved reference | `IMAGE_TO_IMAGE` | verified image-edit provider, approved/private reference |
| Review only | `VISION_EVALUATE` | selected asset is campaign-scoped |
| Missing approval, rights, direction or capability | `BLOCK` | report missing prerequisite |

The current text-to-image code is not proof of image-to-image support. Before offering **Align & Regenerate**, build a server-side image-edit adapter, provider capability registry and tests. Assets require MIME/size/hash validation, malware/content scan, private storage, rights status, provenance, parent IDs, model/prompt version and human approval.

### 5.4 Moodboard and vision evaluation

Generate/evaluate eight separate assets: Architecture, Graphic, Stationery, Digital, Product, Packaging, Promotional Items and Fashion. A collage may be exploratory only; it cannot replace an approvable item or a RAG source.

For Key Visual, Moodboard and deck images evaluate independently: strategy/creative alignment; Visual Direction alignment; Key Visual continuity; semantic fit to visual brief/slide claim; touchpoint fit; legibility/composition; rights/IP/production risk; and evidence/provenance completeness.

Suggested data records (adapt table names only if schema requires): `campaign_visual_directions`, `campaign_key_visuals`, `campaign_key_visual_moodboard_items`, `campaign_visual_assets`, `campaign_visual_agent_runs`, and immutable ingestion outbox events. Every record is campaign/brand scoped and includes lineage, selected/approved status, rights, hash and audit fields.

Required tests: parent gates/staleness, all four image routes, unsupported edit model, asset isolation, forged MIME/URL, image prompt injection, all eight moodboard items, semantic-vs-Key-Visual alignment separately, and blocking raw/unapproved/stale assets from snapshots.

## 6. Surface C — Campaign Proposal Builder

### 6.1 Role, entry and page state

It is an **Integrity Evaluator for executive-team proposal files**, not a free-form proposal writer. It opens only when Foundation Pack, sections 3/4/5/5.5 and proposal-team files are selected and approved/ready. Evidence gaps block evaluation/export; generation does not fill them.

Workflow state: `not ready → source inventory → team-file ingestion → evaluation → needs revision / aligned → owner approval → compiling → QA passed → download`. Show source version, approval, hash, rights/stale state and every finding’s affected section/rule/evidence/impact. Never show secrets, raw prompts or chain-of-thought.

### 6.2 Integrity evaluation

Use a pinned Proposal Snapshot and pinned rule subsets from sections 3/4/5/5.5. Report only actual contradictions, rule violations, double-counting or evidence gaps: strategy/media target-SMP-message-RTB conflicts; unsupported media cost/reach/frequency/inventory; conflict with media roles/channels/ATL/BTL/TTL/Influencer/PR; conflict with approved creative; or visual proposal material that contradicts Visual Direction/Key Visual.

Do not require every rule to be positively affirmed or create findings for harmless omitted detail. Numerical/media claims without evidence cannot be `ALIGNED`.

Use records equivalent to `campaign_proposals`, `campaign_proposal_sections`, `campaign_proposal_sources`, `campaign_proposal_knowledge_sets`, `campaign_proposal_knowledge_sources`, `campaign_proposal_agent_runs`, `campaign_proposal_evaluations`, `campaign_proposal_findings`, `campaign_proposal_slide_manifests`, and export jobs/audit events. Every evaluation/export remains reproducible through source hashes, rule versions, retrieval IDs, model/prompt version, selected visual and output hash.

### 6.3 Final PPTX compiler

Clone `D:\Arash\Presentation\sample-fa.pptx` for every export; never overwrite it. Preserve masters/layouts, RTL behavior, fonts and brand chrome.

For every slide create:

- `slide_content_manifest`: claim, evidence IDs, campaign-section coverage, layout and QA status;
- `slide_visual_manifest`: visual brief, Visual Direction/Key Visual version, approved asset, crop, placeholder ID and vision-QA status.

Every inherited **“Click icon to add picture”** placeholder must receive an approved, non-stale, slide-relevant asset. Empty placeholders, generic decoration, unapproved/stale asset, overflow, broken RTL/font or failed vision QA fail export. The template is a design source, never campaign evidence.

Required tests: readiness/source-rule pinning, zero retrieval, trusted-citation validation, upload isolation, stale invalidation, retry-safe ingestion/export, template immutability, each image placeholder filled, coverage of sections 3/4/5/5.5 and rendered PPTX QA.

## 7. Canonical rule package

Only the following eight local draft sources can be uploaded after explicit owner approval:

- `docs/rules/03_campaign_strategy_do_dont_fa.md`
- `docs/rules/03_campaign_strategy_evaluator_rubric_fa.md`
- `docs/rules/04_media_strategy_do_dont_fa.md`
- `docs/rules/04_media_strategy_evaluator_rubric_fa.md`
- `docs/rules/05_creative_strategy_do_dont_fa.md`
- `docs/rules/05_creative_strategy_evaluator_rubric_fa.md`
- `docs/rules/05_5_visual_identity_do_dont_fa.md`
- `docs/rules/05_5_visual_identity_evaluator_rubric_fa.md`

No files have been uploaded and no Vector Store IDs exist in this plan. After approval: upload immutable versions, store provider IDs and hashes server-side (not in frontend/source Markdown), then test retrieval/isolation.

## 8. Red Team hard-release gates

Block release if: a removed key is accepted anywhere; legacy data is silently deleted/mapped; an AI result is approved without human/version lineage; untrusted content changes authority/scope/rules; run provenance is incomplete; raw/unapproved/stale/cross-campaign data enters knowledge/deck; image-to-image is advertised without verified support; unresolved findings remain without explicit risk acceptance; or any deck placeholder/RTL/font/layout/visual-manifest check fails.

Multi-tenant entitlement work remains demo-deferred by owner decision, but all new resource/file/snapshot/job/provider actions must remain campaign and brand scoped with server-side authorization.

## 9. Delivery order and handoff

1. Preflight report — no mutations.
2. Section-5 taxonomy migration/legacy archive/BexMuse label changes/tests.
3. Section-5 agent/rule/snapshot/approval work/tests.
4. Section-5.5 schema/manifests/Visual Direction agent/tests.
5. Key Visual image router/Vision Evaluator/tests.
6. Eight Moodboard flows/tests.
7. Proposal snapshot/ingestion/Integrity Evaluator/tests.
8. PPTX compiler/rendered QA/end-to-end test.
9. Owner rule approval, controlled provider upload, integration verification and release report.

Each phase is separately reviewable, has its own migration and tests, and is committed independently. Do not bypass a failed phase with silent data changes.

This master plan overrides older conflicting notes. Its companion documents are `VIBE_SECTION_05_CREATIVE_AGENTS.md`, `VIBE_SECTION_05_5_VISUAL_IDENTITY_AGENTS.md`, `VIBE_CAMPAIGN_PROPOSAL_BUILDER_BACKEND.md`, and the eight `docs/rules/` files.
