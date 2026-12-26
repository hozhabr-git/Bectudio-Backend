# Bextudio Flow Audit: Creative Strategy and Creative Development

**Audit mode:** Read-only code trace. **Branch:** `codex/integrate-parisa-campaign-v2`. **Date:** 2026-08-16. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:1`]

## Scope and method

- This report traces repository behavior; it does not claim that pending migrations are applied to any live database. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:1`]
- The audited priority-one routes are `/campaign-studio/[campaignId]/creative-ideation` and `/campaign-studio/[campaignId]/proposal-builder`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:14`] [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:20`]
- The current display names are **Creative Strategy**, **Visual Development**, **Creative Development**, **Assets**, and **Proposal**. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:13`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:63`]
- Historical internal identifiers remain `FOUNDATION`, `VISUAL_DEVELOPMENT`, `BUILD`, `PRESENTATION_BUILDER`, `BIG_IDEA`, `CAMPAIGN_THEME`, `BRAND_NARRATIVE`, `STORYTELLING`, `MESSAGING_HIERARCHY`, and `CREATIVE_TERRITORIES`; these are not naming defects. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:11`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:52`] [VERIFIED `features/campaign-studio/creative-ideation/types.ts:1`]
- No screenshots were created because the brief permits only this report file to be written. [VERIFIED task constraint]

## Priority 1 flow trace

### Step 1 — Enter Creative Strategy

- **Route:** `/campaign-studio/[campaignId]/creative-ideation`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:14`]
- **File:** `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx` and `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:1`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:1`]
- **Arrival:** A server component requires a Campaign Studio Pilot user, loads Creative Strategy and Visual Development in parallel, and calls `notFound()` if either read model is absent. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:16`]
- **Renders:** The route opens on **Strategy** by default and offers **Visual Development** as the second tab. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:13`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:25`]
- **Actions available:** Select Strategy or Visual Development; return through the Campaign breadcrumb. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:38`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | A shared Campaign Studio `loading.tsx` exists; there is no route-specific Creative Strategy loading state. [VERIFIED `app/(app)/campaign-studio/loading.tsx:1`] |
| Empty | Missing route data becomes campaign-scoped `notFound()`, not an inline empty workspace. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:21`] |
| Error | No route-specific error boundary was found; errors rise to the surrounding Next.js boundary. [VERIFIED repository file inventory] |
| Success | Both read models load and the Strategy tab renders. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:17`] |
| Partial | Strategy can render a locked preparation state while Campaign Knowledge is incomplete. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:321`] |
| No permission | Unauthenticated users are redirected to login; non-Platform Owners are redirected to `/home`. [VERIFIED `features/auth/queries.ts:71`] [VERIFIED `features/auth/queries.ts:117`] |

- **Missing states:** There is no route-local recovery action for loader failure and no explicit access-denied explanation. [VERIFIED repository file inventory] [VERIFIED `features/auth/queries.ts:117`]
- **Blocking conditions:** Pilot access is currently restricted to Platform Owners. [VERIFIED `features/campaign-studio/access.ts:7`]
- **Async work:** Server-side Creative Strategy and Visual Development loaders execute in parallel. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:17`]
- **Exit paths:** Campaign breadcrumb, Visual Development tab, global navigation, or a redirect from the authorization guard. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:23`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:38`]
- **Evidence:** Route metadata is exactly `Creative Strategy | Campaign Studio`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:10`]

### Step 2 — Choose one of six Strategy sections

- **Route:** `/campaign-studio/[campaignId]/creative-ideation?section=<section>`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1170`]
- **File:** `features/campaign-studio/creative-ideation/types.ts` and `CreativeIdeationWorkspace.tsx`. [VERIFIED `features/campaign-studio/creative-ideation/types.ts:1`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1162`]
- **Arrival:** The selected query-string section is normalized; otherwise the first valid section is selected. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:462`]
- **Renders:** Big Idea, Campaign Theme, Brand Narrative, Storytelling, Messaging Hierarchy, and Creative Territories. [VERIFIED `features/campaign-studio/creative-ideation/types.ts:1`]
- **Actions available:** Select a section, Explore ideas, or Ask the Brain about a saved direction. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1187`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Section changes are synchronous client-state/URL changes; no section skeleton is implemented. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1162`] |
| Empty | A section can have no saved directions and no assistant suggestion; the composer remains available when unlocked. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1306`] |
| Error | Action failures appear in the workspace notice area through action result messages. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:741`] |
| Success | The chosen section receives its own direction library, thread, evaluations, and approval. [VERIFIED `features/campaign-studio/creative-ideation/services.ts:276`] [VERIFIED `features/campaign-studio/creative-ideation/services.ts:403`] |
| Partial | Legacy selected/refined rows are mapped to the current approval read model when preferred columns are unavailable. [VERIFIED `features/campaign-studio/creative-ideation/direction-schema-compat.ts:31`] |
| No permission | The route-level Pilot guard applies before section interaction. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:16`] |

- **Missing states:** There is no per-section loading indicator when changing section or refetching after a mutation. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1162`]
- **Blocking conditions:** The workspace is locked until all five Campaign Knowledge sources are ready. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:329`]
- **Async work:** Section data is preloaded in the route read model; actions revalidate the route after writes. [VERIFIED `features/campaign-studio/creative-ideation/services.ts:215`] [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:311`]
- **Exit paths:** Select another section, Visual Development, or Campaign overview. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1793`]
- **Evidence:** The locked copy is exactly `Campaign Knowledge is being prepared` and `Your creative workspace becomes available when all five Campaign Knowledge sources are ready.` [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:329`]

### Step 3 — Explore and receive a Suggested direction

- **Route:** Creative Strategy, **Explore ideas** mode. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:83`]
- **File:** `CreativeIdeationWorkspace.tsx`, `creative-ideation/actions.ts`, and `agents.ts`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:741`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:502`] [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:206`]
- **Arrival:** The composer asks the user to `Describe the creative possibility you want to explore...`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1306`]
- **Renders:** The latest assistant response is the full **Suggested direction**; earlier assistant responses appear in **Direction history** with date, one-line preview, and conditional Show more/Show less. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:548`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1382`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1495`]
- **Actions available:** Submit an exploration request, Ask the Brain, Save direction, or try a different direction. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1382`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | The composer and actions enter pending state while the server action runs. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:741`] |
| Empty | The composer remains visible without a suggestion or history. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1306`] |
| Error | The workspace reports a safe action error instead of rendering provider details. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:619`] |
| Success | A strict structured suggestion and evidence state are returned and persisted to the section thread. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:32`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:570`] |
| Partial | `INSUFFICIENT_EVIDENCE` still displays exploratory output with `Campaign Knowledge did not contain enough context. Treat this as exploratory thinking.` [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:790`] |
| No permission | Authorization and request-rate checks execute server-side before generation. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:509`] |

- **Missing states:** The UI does not identify which knowledge source was insufficient. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:790`]
- **Blocking conditions:** Empty input, pending work, read-only/locked workspace, or unavailable Direction canvas disables submission. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1306`]
- **Async work:** OpenAI receives the section, campaign/brand context, current/draft directions, request, previous response ID when compatible, Campaign Knowledge vector store, and strict JSON schema. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:263`]
- **Exit paths:** Save the suggestion, Ask the Brain, generate another suggestion, or change section. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1382`]
- **Evidence:** The generation agent produces only; it does not evaluate or approve. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:206`]

### Step 4 — Save or edit a Direction

- **Route:** Creative Strategy, section Direction library. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1808`]
- **File:** `CreativeIdeationWorkspace.tsx` and `direction-actions.ts`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:825`] [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:243`]
- **Arrival:** Save direction validates the source assistant message, exact generation run, current Brain build/vector store/rule, content hash, and evidence references. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:137`]
- **Renders:** Saved Direction cards show content, source, date, approval state, Ask the Brain, Edit, and an overflow approval-removal action when applicable. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1900`]
- **Actions available:** Create, edit, Ask the Brain, approve/replace approval after evaluation, or remove approval. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1808`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Save/edit actions use pending button state; no card-level skeleton is rendered. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:825`] |
| Empty | The section can show zero Directions and provides create/explore controls. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1808`] |
| Error | Invalid or stale provenance is rejected server-side and returned as a safe action error. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:137`] |
| Success | The exact suggestion becomes a persisted Direction; edit uses optimistic concurrency on `updated_at`. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:243`] [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:478`] |
| Partial | Developing an insufficient-evidence suggestion is allowed, but directly saving it as evidence-backed output is not. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:243`] [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:336`] |
| No permission | Every action rechecks Campaign Studio Pilot access server-side. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:250`] |

- **Missing states:** There is no merge/recovery UI for an optimistic-concurrency conflict. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:478`]
- **Blocking conditions:** A generated Direction cannot be saved when its source run is stale, mismatched, or lacks sufficient evidence. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:137`]
- **Async work:** Persistence and route revalidation occur server-side; editing an approved Direction clears its approval. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:478`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:165`]
- **Exit paths:** Return to Explore, Ask the Brain, approve the evaluated Direction, or change section. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:921`]
- **Evidence:** Only one Direction can be approved per section at the database level. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:58`]

### Step 5 — Ask the Brain and approve a Direction

- **Route:** Creative Strategy, **Ask the Brain** mode. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:83`]
- **File:** `CreativeIdeationWorkspace.tsx`, `creative-ideation/actions.ts`, and `agents.ts`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1544`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:626`]
- **Arrival:** Ask the Brain persists/selects the exact Direction, switches mode, and evaluates that Direction against current Campaign Knowledge and the current rule. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:870`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:650`]
- **Renders:** The evaluation status, explanation, violated criteria, confidence, evidence references, and prior alignment history. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:741`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1544`]
- **Actions available:** Ask the Brain, Approve direction/Replace approved direction, edit, or return to Explore ideas. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1544`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | The evaluation action is pending and approval remains unavailable until a current result exists. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:962`] |
| Empty | Before evaluation, the panel explains that Creative Reflection appears after asking for perspective. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1544`] |
| Error | Provider/action failure returns a safe review error. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:799`] |
| Success | `ALIGNED` or `NEEDS_ATTENTION` is a completed evaluation and can be followed by human approval. [VERIFIED `features/campaign-studio/creative-ideation/types.ts:45`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:682`] |
| Partial | `INSUFFICIENT_EVIDENCE` is shown but blocks approval and asks the user to review Campaign Knowledge and ask again. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1611`] |
| No permission | Server authorization and rate limiting precede the model call. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:632`] |

- **Missing states:** The insufficient-evidence message does not name the missing source or offer a direct link to repair it. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1611`]
- **Blocking conditions:** Approval requires a persisted Direction and a current evaluation that is not `INSUFFICIENT_EVIDENCE`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:682`]
- **Async work:** The evaluator receives the exact Direction ID/content hash, Campaign Knowledge build/vector store, rule version, and a server-valid evidence allowlist; it persists the run and result. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:688`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:741`]
- **Exit paths:** Approve/replace, edit and re-evaluate, return to Explore, or select another saved Direction. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1544`]
- **Evidence:** The evaluator compares only and cannot rewrite, select, or approve the Direction. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:206`]

### Step 6 — Approve or reconfirm Creative Strategy

- **Route:** Creative Strategy header. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1688`]
- **File:** `CreativeIdeationWorkspace.tsx`, `foundation-actions.ts`, and the approved-directions migration. [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:37`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:293`]
- **Arrival:** All six sections must each have one approved Direction. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1688`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:58`]
- **Renders:** Progress appears as `N of 6 Sections complete`; the completion state is `Ready for Visual Development`. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1688`]
- **Actions available:** `Approve Strategy` initially or `Reconfirm Strategy` after invalidation. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1760`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Approval/reconfirmation uses a pending server action. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1101`] |
| Empty | With zero approvals the progress remains 0 of 6 and the approval action is unavailable. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1688`] |
| Error | Snapshot/readiness RPC errors return through the workspace notice. [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:160`] |
| Success | A READY six-section immutable Strategy snapshot and `READY_FOR_VISUAL_DEVELOPMENT` readiness are recorded. [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:104`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:293`] |
| Partial | Six approved Directions can exist while the prior snapshot is out of date and needs reconfirmation. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:652`] |
| No permission | The server action rechecks Pilot authorization. [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:45`] |

- **Missing states:** The UI does not identify which Direction or Campaign Knowledge dependency invalidated the snapshot. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1720`]
- **Blocking conditions:** Exactly six approved section Directions and current Campaign Knowledge/rules are required. [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:104`]
- **Async work:** The database validates dependencies, marks readiness, creates a snapshot, and supersedes stale snapshots. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:293`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:471`]
- **Exit paths:** Continue to Visual Development or revisit any section. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:38`]
- **Evidence:** Stale copy is exactly `Approved Strategy is out of date` and `An approved direction or Campaign Brain knowledge changed after the last confirmation. Review all six approved directions, then reconfirm the Strategy to continue to Visual Development.` [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1720`]

### Step 7 — Enter Visual Development

- **Route:** The Visual Development tab on the same creative-ideation route. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:13`]
- **File:** `VisualDevelopmentWorkspace.tsx` and `visual-development/ui-services.ts`. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1592`] [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:40`]
- **Arrival:** The read model loads current/historical Strategy snapshot, Visual Language, Key Visuals, Moodboards, evaluations, and assets. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:40`]
- **Renders:** Three stages: Visual Language, Key Visual, and Moodboard. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:66`]
- **Actions available:** Select a stage and use its generation, evaluation, human confirmation, or history controls. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1646`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Server route loading is shared; stage actions have pending states. [VERIFIED `app/(app)/campaign-studio/loading.tsx:1`] [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:39`] |
| Empty | Each stage has an empty/generation workspace once prerequisites are ready. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:941`] |
| Error | Actions return safe success/error results through a common wrapper. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:39`] |
| Success | A current READY Strategy unlocks Visual Language. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:53`] |
| Partial | Historical/stale artifacts remain visible as Reference-only context. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:414`] |
| No permission | The parent route guard applies to the complete Visual Development workspace. [VERIFIED `app/(app)/campaign-studio/[campaignId]/creative-ideation/page.tsx:16`] |

- **Missing states:** Actual `stale_reason` values are loaded but not rendered; the user receives generic dependency copy. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:107`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:414`]
- **Blocking conditions:** A current READY six-section Strategy snapshot matching the active Brain build is required. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:53`]
- **Async work:** The server read model resolves exact dependency versions and current/historical artifacts. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:40`]
- **Exit paths:** Strategy tab, another Visual Development stage, or Campaign overview. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:38`]
- **Evidence:** Header copy is exactly `Visual Development` and `Turn the Approved Strategy into an executable visual system.` [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1592`]

### Step 8 — Develop Visual Language

- **Route:** Visual Development, Visual Language stage. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:66`]
- **File:** `VisualDevelopmentWorkspace.tsx`, `ui-actions.ts`, and `art-direction.ts`. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:941`] [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:115`]
- **Arrival:** A current READY Strategy snapshot is resolved with current rules and Campaign Knowledge. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:115`]
- **Renders:** Generated Visual Language structure, source context, Vision Manifest, Creative Reflection, status, and Reference-only history when stale. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:392`]
- **Actions available:** Explore, edit, Ask the Brain through Creative Reflection, and mark ready for Key Visual. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:941`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Generation/evaluation/readiness actions expose pending states. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:58`] |
| Empty | The Explore composer is shown when Strategy is current and no current Visual Language exists. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1061`] |
| Error | The common action wrapper returns a safe message. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:39`] |
| Success | A DRAFT can be evaluated and then human-marked `READY_FOR_KEY_VISUALS`. [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:23`] [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:201`] |
| Partial | Stale Visual Language remains visible as Reference only. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:946`] |
| No permission | Server actions require the Pilot user before model/database work. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:58`] |

- **Missing states:** The disabled Explore control has no adjacent field-level reason; users infer the cause from the broader locked/stale panel. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1077`]
- **Blocking conditions:** Explore is disabled while pending, when no READY Strategy exists, when that Strategy is stale, or when the request is empty. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1077`]
- **Async work:** Generation pins Brain build/vector store, Strategy snapshot ID/hash, rule, prompt, and model; evaluation independently compares and validates evidence server-side. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:132`] [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:177`]
- **Exit paths:** Mark ready, continue editing/evaluating, select a historical version, or return to Strategy. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:392`]
- **Evidence:** Creative Reflection appears twice for the same current Visual Language: once in the center card and once in the context panel. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:981`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:481`]

### Step 9 — Generate and select a Key Visual

- **Route:** Visual Development, Key Visual stage. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:66`]
- **File:** `VisualDevelopmentWorkspace.tsx`, `ui-actions.ts`, and `key-visual-concepts.ts`. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1110`] [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`]
- **Arrival:** The scope requires current Visual Language in `READY_FOR_KEY_VISUALS`, matching the active Brain/vector store and current Strategy snapshot. [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`]
- **Renders:** Generated/uploaded concepts, Visual Brief, image, Creative Reflection, Vision Manifest, selection and stale state. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:564`]
- **Actions available:** Generate, upload, Ask the Brain, select/deselect, and inspect a candidate. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1110`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Generate/upload/evaluate/select actions expose pending states. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:207`] |
| Empty | The stage explains that Visual Language must be ready before a Key Visual can be developed. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:329`] |
| Error | Provider/storage/action failure is mapped to a safe action result. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:39`] |
| Success | A current ACTIVE concept can be evaluated and human-selected. [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:33`] [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:267`] |
| Partial | A dependency-invalidated concept remains Reference only and is deselected. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:616`] [VERIFIED `supabase/migrations/20260810131500_campaign_key_visual_concepts.sql:331`] |
| No permission | Server actions enforce Pilot access. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:207`] |

- **Missing states:** The stale panel does not identify the exact Visual Language version that changed. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:616`]
- **Blocking conditions:** Generate requires ready Visual Language and non-empty intent; upload requires the same prerequisite and a file. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1206`]
- **Async work:** Generator uses the approved Strategy, ready Visual Language, and user intent; evaluator compares only and cannot generate, select, or approve. [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`]
- **Exit paths:** Select a concept, generate/upload another, inspect history, or continue to Moodboard. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1110`]
- **Evidence:** Human selection has its own `selection_version`, and Visual Language invalidation marks dependent concepts STALE and unselected. [VERIFIED `supabase/migrations/20260810131500_campaign_key_visual_concepts.sql:56`] [VERIFIED `supabase/migrations/20260810131500_campaign_key_visual_concepts.sql:331`]

### Step 10 — Build and confirm the Moodboard

- **Route:** Visual Development, Moodboard stage. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:66`]
- **File:** `VisualDevelopmentWorkspace.tsx`, `key-visual-moodboard.ts`, and `ui-actions.ts`. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1273`] [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:504`]
- **Arrival:** Ready Visual Language and at least one current human-selected Key Visual are required. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:329`]
- **Renders:** Composite Moodboard, selected concept context, manifest/evidence, Creative Reflection, and Draft/Ready for Proposal/Out of date status. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:707`]
- **Actions available:** Build, upload, Ask the Brain, confirm for Proposal, or create another board. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1273`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Generation/upload/evaluation/confirmation actions use pending states. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:286`] |
| Empty | The stage says `Select at least one Key Visual before building the Moodboard.` [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:329`] |
| Error | The common action wrapper provides a safe action error. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:39`] |
| Success | A completed `ALIGNED` or `NEEDS_ATTENTION` board evaluation can be human-confirmed `READY_FOR_PROPOSAL`. [VERIFIED `supabase/migrations/20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql:11`] |
| Partial | `INSUFFICIENT_EVIDENCE` remains visible but requires another board/evaluation before confirmation. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:748`] |
| No permission | Server actions require Pilot authorization. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:286`] |

- **Missing states:** Generic stale copy does not identify the specific selected concept/version change even though the database stores a reason code. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:748`] [VERIFIED `supabase/migrations/20260810134500_campaign_key_visual_moodboards.sql:277`]
- **Blocking conditions:** Build requires ready Visual Language and selected Key Visuals; confirmation additionally requires acceptable rights, exact current dependencies, completed evaluation, and each selected Key Visual to be ALIGNED. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1407`] [VERIFIED `supabase/migrations/20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql:21`]
- **Async work:** Generation/evaluation pins exact Brain, Strategy, Visual Language, Key Visual selection versions/manifests, board manifest, and rule versions. [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:504`] [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:926`]
- **Exit paths:** Confirm for Proposal, build another board, revisit Key Visual, or return to Strategy. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1273`]
- **Evidence:** Key Visual changes automatically stale affected Moodboards with `SELECTED_KEY_VISUAL_STALE` or `SELECTED_KEY_VISUAL_SET_CHANGED`. [VERIFIED `supabase/migrations/20260810134500_campaign_key_visual_moodboards.sql:277`]

### Step 11 — Enter Creative Development

- **Route:** `/campaign-studio/[campaignId]/proposal-builder`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:20`]
- **File:** Route page and `ProposalBuilderWorkspace.tsx`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:1`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:133`]
- **Arrival:** The server requires a Pilot user, loads the existing workspace, and calls `notFound()` when absent. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:22`]
- **Renders:** Header `Creative Development`, plus **Assets** and **Proposal** tabs. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:63`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:133`]
- **Actions available:** Create/review Assets or open the Proposal builder. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:144`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Proposal code is dynamically loaded with a dedicated loading message; the route uses shared Campaign Studio loading. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:76`] [VERIFIED `app/(app)/campaign-studio/loading.tsx:1`] |
| Empty | Assets can show no saved Assets; Proposal can show an empty finalized-Asset library. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:349`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:900`] |
| Error | Loader failure rises to the surrounding error boundary; actions show safe local messages. [VERIFIED repository file inventory] [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:113`] |
| Success | Existing Assets load and can be selected in the right rail. [VERIFIED `features/campaign-studio/proposal-builder/execution-assets-ui-services.ts:170`] |
| Partial | When revision schema is unavailable, existing Assets are review-only and creation/edit/evaluation controls are disabled. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:291`] |
| No permission | Route-level Pilot authorization applies. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:22`] |

- **Missing states:** Schema-unavailable mode offers no in-product remediation beyond refresh/setup copy. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:291`]
- **Blocking conditions:** Asset mutation requires the revision workflow to be READY. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:217`]
- **Async work:** Workspace data loads server-side; Proposal code loads on demand client-side. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:24`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:76`]
- **Exit paths:** Assets, Proposal, Campaign breadcrumb, or global navigation. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:144`]
- **Evidence:** Route metadata is exactly `Creative Development | Campaign Studio`. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:9`]

### Step 12 — Create an Asset

- **Route:** Creative Development, Assets tab. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:63`]
- **File:** `CreativeAssetComposer.tsx` and `creative-assets-actions.ts`. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:1`] [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:163`]
- **Arrival:** The composer begins with the first active catalog Asset type. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:39`]
- **Renders:** `Create an Asset` with copy `Write, generate, or upload the exact version you want to evaluate.` [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:291`]
- **Actions available:** Write content, `Draft it for me`, `Use this draft`, `Save Asset`, `Ask the Brain`, `Generate & evaluate`, or `Upload & evaluate`, depending on Asset type. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:108`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Text/image generation, upload, save, and evaluation expose pending controls. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:108`] |
| Empty | Empty composer is usable when the catalog and revision workflow are available. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`] |
| Error | Safe action errors are displayed without provider details. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:113`] |
| Success | A text/image Asset version is persisted with brief, rights, provenance, and content hash. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:268`] |
| Partial | AI text draft is client-editable and deliberately not persisted until the user saves/asks the Brain. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:163`] |
| No permission | Server actions require Pilot authorization through the execution scope. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:268`] |

- **Missing states:** Catalog-unavailable copy offers refresh but no setup deep link. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`]
- **Blocking conditions:** No active catalog, unavailable revision schema, invalid content/file, or missing upstream execution scope blocks creation/evaluation. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:208`]
- **Async work:** Draft generation does not persist; image generation is grounded in the approved Key Visual and registered with provenance before evaluation. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:163`] [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:194`]
- **Exit paths:** Save, Ask the Brain, cancel/new Asset, select a saved Asset, or open Proposal. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:108`]
- **Evidence:** Empty catalog copy is exactly `Creative Asset catalog is unavailable` and `Refresh after the Creative Development database setup is complete.` [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`]

### Step 13 — Ask the Brain, edit, and version an Asset

- **Route:** Creative Development, selected saved Asset. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:435`]
- **File:** `ProposalBuilderWorkspace.tsx`, `creative-assets-actions.ts`, `evaluator-6.ts`, and `execution-assets-ui-services.ts`. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:435`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:472`]
- **Arrival:** The read model groups each logical Asset into current, candidate, and history and matches evaluations by exact content hash. [VERIFIED `features/campaign-studio/proposal-builder/execution-assets-ui-services.ts:281`] [VERIFIED `features/campaign-studio/proposal-builder/execution-assets-ui-services.ts:324`]
- **Renders:** One Asset action bar, exact current content, Campaign Brain findings directly below, prior runs, Asset Brief, and a recoverable candidate when evaluation fails. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:626`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:846`]
- **Actions available:** Edit asset, Ask the Brain/Re-evaluate, Send to Proposal, or in edit mode Cancel and Update & evaluate. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:695`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Candidate enters `EVALUATION_PENDING`; controls lock and updating/evaluating state renders. [VERIFIED `features/campaign-studio/proposal-builder/execution-assets-ui-types.ts:29`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:846`] |
| Empty | Before evaluation, copy says `Ask the Brain about this exact saved version to see the response here.` [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:626`] |
| Error | Technical failure preserves the candidate and prior current version; it does not silently promote. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:113`] |
| Success | Any completed ALIGNED/NEEDS_ATTENTION/INSUFFICIENT_EVIDENCE result is attached to exact version/hash and atomically promotes a candidate revision. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:99`] [VERIFIED `supabase/migrations/20260814181126_execution_asset_revision_promotion.sql:63`] |
| Partial | A failed/blocked candidate remains recoverable with Continue editing and Retry evaluation while the previous current version remains authoritative. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:846`] |
| No permission | Evaluator execution requires server authorization, rate limit, service-role persistence, and current scope. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:472`] |

- **Missing states:** The UI does not expose low-level missing dependency/rule identifiers; it intentionally maps them to safe blocked messages. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-contract.ts:126`]
- **Blocking conditions:** Evaluation fails closed unless exact Campaign Brain inputs, current Strategy, ready Visual Language, selected Key Visuals, confirmed Moodboard, approved Evaluator rules, Asset provenance, and content integrity are valid. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:208`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:495`]
- **Async work:** The evaluator verifies bytes/hash, pins every dependency/rule/provider/model/prompt version, validates evidence references server-side, rechecks dependency hash after the model call, then persists atomically. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:340`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:704`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:737`]
- **Exit paths:** Promote, retry candidate, continue editing, inspect prior runs, select another Asset, or send current to Proposal. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:846`]
- **Evidence:** The action contract distinguishes `PROMOTED`, `REVISION_PRESERVED`, and `CURRENT_REEVALUATED`. [VERIFIED `features/campaign-studio/proposal-builder/execution-assets-ui-types.ts:92`]

### Step 14 — Send a finalized Asset to Proposal

- **Route:** Creative Development, selected saved Asset. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`]
- **File:** `ProposalBuilderWorkspace.tsx`, `creative-assets-actions.ts`, and `presentation-assets.ts`. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`]
- **Arrival:** Send operates on the human-selected current, non-stale Asset version. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] [VERIFIED `supabase/migrations/20260814181126_execution_asset_revision_promotion.sql:410`]
- **Renders:** The action is `Send to Proposal`; finalized Assets later appear in the Proposal Asset library. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`] [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`]
- **Actions available:** Send current Asset, then navigate to Proposal. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | Finalization is a pending server action. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] |
| Empty | No selected Asset means no detail action; no finalized Assets produces an empty Proposal library. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:341`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:900`] |
| Error | Finalization RPC errors return as safe action errors. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] |
| Success | Lifecycle becomes `FINALIZED_FOR_PROPOSAL`; the Proposal mapper preserves immutable Asset/evaluation references. [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`] |
| Partial | All completed evaluation statuses may be sent by current product policy; Send is not an ALIGNED-only approval gate. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:462`] |
| No permission | Finalization executes server-side under Pilot authorization. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] |

- **Missing states:** The finalization action does not visibly explain its one-way lifecycle effect before execution. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`]
- **Blocking conditions:** Candidate, stale, historical, or non-current versions cannot be sent. [VERIFIED `supabase/migrations/20260814181126_execution_asset_revision_promotion.sql:410`]
- **Async work:** A service-role RPC finalizes the exact selected version; no Proposal slide is generated automatically. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:365`] [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`]
- **Exit paths:** Proposal tab, another Asset, or continue creating Assets. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:144`]
- **Evidence:** Only `FINALIZED_FOR_PROPOSAL` Assets are mapped into the Proposal library. [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`]

### Step 15 — Assemble the Proposal

- **Route:** Creative Development, Proposal tab. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:63`]
- **File:** `PresentationBuilderWorkspace.tsx`, `PresentationBuilderController.tsx`, `presentation-draft.ts`, and `presentation-templates.ts`. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1`] [VERIFIED `features/campaign-studio/proposal-builder/presentation-draft.ts:10`]
- **Arrival:** Finalized Assets are converted into immutable Proposal library references and a deterministic client draft with two initial slides. [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`] [VERIFIED `features/campaign-studio/proposal-builder/presentation-draft.ts:10`]
- **Renders:** Setup, Assets, Structure, Build, Review, and Publish stages. [VERIFIED `features/campaign-studio/proposal-builder/presentation-preview-types.ts:6`]
- **Actions available:** Configure, select Assets, edit slide structure/content, preview, review, reset, and move between stages. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1731`]
- **States:**

| State | Observed behavior |
|---|---|
| Loading | The entire Proposal builder is dynamically loaded from the parent workspace. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:76`] |
| Empty | Asset library displays `No Assets in this library`; uploads are explicitly not approved Campaign Assets. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:900`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:935`] |
| Error | No server persistence/export error state exists because those integrations are not connected. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`] |
| Success | Users can assemble and preview a client-side draft. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx:74`] |
| Partial | Review says `The Campaign Brain is not connected in this development preview.` and the UI says `Preview only — not saved`. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1532`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:526`] |
| No permission | Parent route authorization applies; there is no separate Proposal permission model. [VERIFIED `app/(app)/campaign-studio/[campaignId]/proposal-builder/page.tsx:22`] |

- **Missing states:** No persisted draft/reload recovery, Campaign Brain review, publish, PPTX export, or share workflow is connected. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx:74`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`]
- **Blocking conditions:** Publish HTML, PPTX export, and share controls are intentionally disabled. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`]
- **Async work:** Only the code chunk loads asynchronously; editing state is local React state. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:76`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx:74`]
- **Exit paths:** Move between Proposal stages, return to Assets, reset, or leave the route. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1731`]
- **Evidence:** Publish copy is exactly `Preview only — publishing and export are not connected.` [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`]

## Priority 2 coverage

### Step 16 — Campaign Studio cold start (partial trace)

- **Route:** `/campaign-studio`. [VERIFIED `app/(app)/campaign-studio/page.tsx:25`]
- **File:** `app/(app)/campaign-studio/page.tsx` and `CampaignPilotList.tsx`. [VERIFIED `app/(app)/campaign-studio/page.tsx:1`] [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:1`]
- **Arrival:** Pilot authorization runs before brands and campaigns are listed. [VERIFIED `app/(app)/campaign-studio/page.tsx:25`]
- **Renders:** Create Campaign, brand prerequisite, or campaign cards. [VERIFIED `app/(app)/campaign-studio/page.tsx:33`] [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:64`]
- **Actions available:** Create Campaign, Continue Setup, or Open Campaign. [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:64`]
- **States:** Loading uses shared Campaign Studio loading; empty states are `A Client Brand is required` or `No Campaigns yet`; no-permission redirects; downstream document upload/Brain-build states were not fully traced. [VERIFIED `app/(app)/campaign-studio/loading.tsx:1`] [VERIFIED `app/(app)/campaign-studio/page.tsx:40`] [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:41`] [UNKNOWN]
- **Missing states:** Full campaign creation, five-document ingestion, and Brain activation are outside the completed trace. [UNKNOWN]
- **Blocking conditions:** A Client Brand and Platform Owner access are required. [VERIFIED `app/(app)/campaign-studio/page.tsx:40`] [VERIFIED `features/campaign-studio/access.ts:7`]
- **Async work:** Brand/campaign list loading is server-side; downstream processing was not traced. [VERIFIED `app/(app)/campaign-studio/page.tsx:25`] [UNKNOWN]
- **Exit paths:** Create or open a Campaign, or global navigation. [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:64`]
- **Evidence:** Empty copy is exactly `No Campaigns yet` and `No Campaign workspaces are available yet.` [VERIFIED `features/campaign-studio/components/CampaignPilotList.tsx:41`]

### Step 17 — Permission denial

- **Route:** All audited Campaign Studio routes. [VERIFIED `features/campaign-studio/access.ts:7`]
- **File:** `features/auth/queries.ts` and `features/campaign-studio/access.ts`. [VERIFIED `features/auth/queries.ts:71`] [VERIFIED `features/campaign-studio/access.ts:7`]
- **Arrival:** Missing sessions redirect to login with `next`; authenticated non-Platform Owners redirect to `/home`. [VERIFIED `features/auth/queries.ts:71`] [VERIFIED `features/auth/queries.ts:117`]
- **Renders:** No Campaign-specific access-denied page is rendered. [VERIFIED `features/auth/queries.ts:117`]
- **Actions available:** Login when unauthenticated; no appeal/request-access action is provided after the role redirect. [VERIFIED `features/auth/queries.ts:71`] [VERIFIED `features/auth/queries.ts:117`]
- **States:** Loading is handled by route navigation; empty/error/success are not applicable; no-permission is a redirect without explanation. [VERIFIED `features/auth/queries.ts:71`]
- **Missing states:** Explicit denied reason, required role, workspace membership context, and request-access recovery are absent. [VERIFIED `features/auth/queries.ts:117`] [VERIFIED `features/campaign-studio/access.ts:7`]
- **Blocking conditions:** `isPlatformOwner` must be true. [VERIFIED `features/campaign-studio/access.ts:7`]
- **Async work:** Session/profile provisioning can occur before authorization. [VERIFIED `features/auth/queries.ts:83`]
- **Exit paths:** Login or Home redirect. [VERIFIED `features/auth/queries.ts:71`] [VERIFIED `features/auth/queries.ts:117`]
- **Evidence:** A TODO states that the temporary Platform Owner gate should be replaced by agency membership/entitlement. [VERIFIED `features/campaign-studio/access.ts:7`]

The general Integrated Brand Brain chat route was located, including locked/new-chat/session-loading behavior, but its complete prompt, citation, conflict, and gap flow was not traced in this audit. [VERIFIED `app/(app)/integrated-brand-brain/brand-brain/page.tsx:20`] [UNKNOWN]

## Answers to the seven audit questions

### 1. What does Ask the Brain use, version, return, persist, and retain?

- In Creative Strategy, Ask the Brain evaluates either an exact Direction ID/content hash or an exact six-section Strategy snapshot against the applicable Campaign Brain build/vector store and current evaluator rule. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:650`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:672`]
- The evaluator input includes Campaign Knowledge retrieval, exact target content, section/campaign context, current rule, and compatible previous response ID; previous response continuity is discarded when Brain build, vector store, rule, or content hash changes. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:263`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:414`]
- The output schema is status, explanation, violated criteria, confidence, and evidence references; literal statuses are `ALIGNED`, `NEEDS_ATTENTION`, and `INSUFFICIENT_EVIDENCE`. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:42`]
- Runs persist target/version hashes, Brain/rule/model/prompt/vector-store provenance, evidence, provider response ID, and usage; evaluations persist current findings, while thread messages preserve generation history. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:317`] [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:741`]
- In Visual Development, Creative Reflection compares exact current Visual Language, Key Visual, or Moodboard artifacts against their pinned upstream dependencies and rules; it does not generate, select, or approve. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:177`] [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`] [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:1003`]
- In Creative Development, Ask the Brain evaluates the exact Asset version/content hash after verifying complete execution provenance and dependency integrity; persisted evidence is server-validated and the dependency hash is rechecked after the model call. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:539`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:689`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:704`]

### 2. Why does Creative Reflection appear twice in Visual Development?

- The current Visual Language is rendered in both the center work area and the right context panel, and both surfaces expose Creative Reflection. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:981`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:481`]
- Both controls invoke the same `evaluateArtDirectionUiAction` with the same current Visual Language ID; they are duplicate entry points, not different evaluator modes. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1510`]
- The visible result is rendered in the context panel, so the center control can feel detached from its outcome. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:392`] [INFERRED]

### 3. Which agents generate and which compare?

| Surface | Generator | Comparator/evaluator | Human authority |
|---|---|---|---|
| Strategy | `BRAINSTORMER` generates Suggestions. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:18`] | `EVALUATOR` compares exact Direction/snapshot and cannot rewrite. [VERIFIED `features/campaign-studio/creative-ideation/agents.ts:206`] | User saves, edits, approves one Direction per section, and approves/reconfirms Strategy. [VERIFIED `features/campaign-studio/creative-ideation/direction-actions.ts:604`] [VERIFIED `features/campaign-studio/creative-ideation/foundation-actions.ts:160`] |
| Visual Language | Visual Language generator creates a DRAFT pinned to Strategy/Brain/rules. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:132`] | Visual Language evaluator compares only. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:177`] | User marks it ready for Key Visual. [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:201`] |
| Key Visual | Key Visual generator creates concepts from Strategy, ready Visual Language, and intent. [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`] | Key Visual evaluator compares the exact Visual Brief/manifest and cannot select. [VERIFIED `features/campaign-studio/visual-development/key-visual-concepts.ts:260`] | User selects/deselects concepts. [VERIFIED `features/campaign-studio/visual-development/ui-actions.ts:267`] |
| Moodboard | Moodboard generator builds a pinned composite/manifest. [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:504`] | Moodboard evaluator compares exact board/dependencies and cannot confirm. [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:1003`] | User confirms a completed evaluation for Proposal. [VERIFIED `supabase/migrations/20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql:11`] |
| Execution Asset | Text/image generation creates candidate Asset content and provenance. [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:163`] [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:194`] | Execution Asset evaluator compares exact version/hash against the complete upstream contract. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:615`] | User edits, chooses retries, and sends current Asset to Proposal. [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`] |

- Every evaluator pins or verifies current Knowledge/dependency versions rather than reading an unversioned display snapshot. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:741`] [VERIFIED `features/campaign-studio/visual-development/key-visual-moodboard.ts:926`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:558`]

### 4. What triggers out-of-date state, and how granular is it?

- Strategy becomes stale when an approved Direction dependency changes, the applicable Brain build changes, a Brain input/document version changes, or the current rule changes. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:587`] [VERIFIED `supabase/migrations/20260809162052_campaign_creative_direction_readiness.sql:1317`]
- Visual Language, Key Visuals, Moodboards, and execution Assets become stale when their pinned upstream dependency or current rule changes. [VERIFIED `supabase/migrations/20260810131500_campaign_key_visual_concepts.sql:331`] [VERIFIED `supabase/migrations/20260810134500_campaign_key_visual_moodboards.sql:277`] [VERIFIED `supabase/migrations/20260811145912_campaign_execution_asset_evaluator_6.sql:895`]
- The database stores dependency IDs/hashes and several reason codes, but current Strategy UI does not load/render its stale reason and Visual UI loads `stale_reason` but shows generic copy. [VERIFIED `features/campaign-studio/creative-ideation/services.ts:262`] [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:107`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:414`]
- Therefore invalidation is dependency-granular in persistence but mostly stage-granular in the user experience. [INFERRED]

### 5. When is Visual Development Explore disabled, and why?

- Visual Language Explore is disabled while a request is pending, when no current READY Strategy snapshot exists, when the snapshot is stale, or when the request is empty. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1077`]
- The broad locked copy is `Approve the Strategy before developing Visual Language.`; the button itself has no adjacent reason. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:329`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1077`]
- Key Visual generation is disabled without ready Visual Language or intent, and Moodboard generation is disabled without ready Visual Language and selected Key Visuals. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1206`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1407`]

### 6. What are the approval/readiness terms and their schema/UI mappings?

| Display term | Internal value/field | Meaning |
|---|---|---|
| Approved Direction | `approved_at`, `approved_by` | One human-approved Direction per section. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:5`] |
| Approved/Ready Strategy | snapshot `READY`; readiness `READY_FOR_VISUAL_DEVELOPMENT` | Six approved Directions were confirmed into a pinned Strategy snapshot. [VERIFIED `features/campaign-studio/creative-ideation/services.ts:357`] [VERIFIED `features/campaign-studio/creative-ideation/services.ts:370`] |
| Out of date | snapshot/readiness `STALE` or missing current snapshot with historical snapshot present | Upstream dependency changed after confirmation. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:652`] |
| Visual Language ready | `READY_FOR_KEY_VISUALS` | Human-confirmed Visual Language can feed Key Visual generation. [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:23`] |
| Key Visual selected | `is_selected`, `selection_version`, ACTIVE | Human selection; not the same as evaluator ALIGNED. [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:33`] |
| Moodboard Ready for Proposal | `READY_FOR_PROPOSAL` | Human-confirmed board after a completed acceptable evaluation and current dependencies. [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:63`] |
| Asset sent to Proposal | `FINALIZED_FOR_PROPOSAL` | Current non-stale Asset version enters the Proposal library. [VERIFIED `features/campaign-studio/proposal-builder/presentation-assets.ts:33`] |

- Contrary to the brief's schema premise, the current repository migration explicitly adds and uses both `approved_at` and `approved_by`; this is an actual current-code finding, not a display/internal naming mismatch. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:5`]
- Legacy `is_selected`/`development_state` Direction fields are compatibility-only and are dropped by the latest approval migration. [VERIFIED `features/campaign-studio/creative-ideation/direction-schema-compat.ts:31`] [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:655`]
- If an approver profile has no usable name/email, the status still remains approved but the display-name lookup returns no label; it does not throw or erase approval. [VERIFIED `features/campaign-studio/creative-ideation/services.ts:291`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:207`]

### 7. Where do Campaign status and `Campaign Brain ready · 2 agents active` come from?

- The Campaign badge `Draft`/`Active`/`Archived` comes directly from `campaign.lifecycleStatus`, mapped by `campaignPilotLifecycleLabel`. [VERIFIED `features/admin/campaign-studio/services.ts:482`] [VERIFIED `features/admin/campaign-studio/types.ts:232`] [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:680`]
- `Campaign Brain ready` and `2 agents active` are computed independently from whether the selected Campaign Brain build is READY. [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:521`] [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:576`]
- The current roadmap phase is separately derived from document completeness and Brain build status. [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:636`]
- A Campaign can therefore display `Draft` while its Campaign Brain is ready and two agents are active; those labels describe different state machines. [INFERRED]
- Proposal readiness in the roadmap service currently filters Moodboards to `READY_FOR_PROPOSAL` plus `ALIGNED`, while the Visual/Evaluator scope permits a human-confirmed board whose completed board evaluation is `NEEDS_ATTENTION`; this is a real cross-surface readiness inconsistency. [VERIFIED `features/admin/campaign-studio/services.ts:427`] [VERIFIED `supabase/migrations/20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql:11`]

## A. Cost to complete

- Creative Strategy requires six repeated section cycles. A typical section requires section selection, one typed request, one model wait, save, Ask the Brain, a second model wait, and human approval; the full Strategy is approximately 31-43 clicks, six or more text submissions, 12 model waits, and one final approval/reconfirmation. [INFERRED]
- Visual Development typically requires Visual Language generation/evaluation/readiness, Key Visual generation/evaluation/selection, and Moodboard generation/evaluation/confirmation: approximately 10-14 primary clicks, 2-3 user inputs/uploads, and 5-7 async waits. [INFERRED]
- Each execution Asset typically requires type selection, content input/generation, save/evaluation, optional revision, and Send to Proposal: approximately 4-7 clicks and 1-2 async waits per Asset. [INFERRED]
- Proposal assembly is a six-stage local workflow with repeated Next/back/edit interactions; because persistence/export are absent, the user must complete it in one browser session and cannot safely resume after reload. [VERIFIED `features/campaign-studio/proposal-builder/presentation-preview-types.ts:6`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx:74`] [INFERRED]
- The highest cognitive cost is distinguishing human approval/readiness from AI alignment status across Strategy, Visual Development, Moodboard, Assets, and Proposal. [INFERRED]

## B. Missing state inventory

| Priority | Missing or weak state | Impact |
|---|---|---|
| P0 | Proposal draft has no persistence/reload recovery. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderController.tsx:74`] | Work can be lost on reload/navigation. [INFERRED] |
| P0 | Roadmap Proposal readiness rejects a NEEDS_ATTENTION Moodboard that other current flows permit. [VERIFIED `features/admin/campaign-studio/services.ts:427`] [VERIFIED `supabase/migrations/20260811131500_allow_human_confirmation_after_completed_moodboard_evaluation.sql:11`] | Users can complete Visual Development yet see inconsistent roadmap readiness. [INFERRED] |
| P1 | No route-specific error recovery for Creative Strategy/Development loaders. [VERIFIED repository file inventory] | A loader failure falls to a generic boundary. [INFERRED] |
| P1 | Strategy/Visual stale notices do not identify the exact changed dependency. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1720`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:414`] | Recovery requires reviewing more material than necessary. [INFERRED] |
| P1 | Disabled generation controls do not expose field-level reasons. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1077`] | Users see inactivity without precise remediation. [INFERRED] |
| P1 | Permission denial redirects without an explanation or request-access path. [VERIFIED `features/auth/queries.ts:117`] | Authorized-looking users can believe the route is broken. [INFERRED] |
| P1 | Revision/catalog unavailable modes have no setup deep link. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`] | Users can only refresh or leave. [INFERRED] |
| P2 | Section changes and post-action revalidation have no localized loading skeleton. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1162`] | Content shifts can look like no-op actions. [INFERRED] |
| P2 | Full Brain Chat evidence/citation/conflict states remain unaudited. [UNKNOWN] | This report cannot assert end-to-end Brain Chat quality. [UNKNOWN] |

## C. Dead ends

- Proposal Publish is an explicit dead end: HTML publish, PPTX export, and sharing are disabled and copy states that publishing/export are not connected. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`]
- An unavailable Asset catalog tells users to refresh after database setup but provides no setup action. [VERIFIED `features/campaign-studio/proposal-builder/components/CreativeAssetComposer.tsx:73`]
- Permission denial silently exits to Home without explaining the required role or offering access recovery. [VERIFIED `features/auth/queries.ts:117`]
- `INSUFFICIENT_EVIDENCE` explains that Campaign Knowledge is insufficient but does not identify or link to the missing input. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1611`]
- Visual stage locks are not absolute dead ends because the Strategy and prerequisite stage tabs remain available on the same route. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationArea.tsx:38`] [INFERRED]

## D. Copy problems and terminology collisions

- **Ready** describes Campaign Brain readiness, Strategy readiness, Visual Language readiness, and Moodboard readiness, each with a different contract. [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:467`] [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1688`] [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:23`]
- **Approved** describes an individual Direction and the aggregate Strategy, while Moodboard uses **Ready for Proposal** and execution Assets use **Send to Proposal**. [VERIFIED `supabase/migrations/20260815194500_approved_creative_foundation_directions.sql:5`] [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:63`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:556`]
- **Draft** describes Campaign lifecycle, visual artifact state, generated text not yet saved, and an unsaved Proposal preview. [VERIFIED `features/admin/campaign-studio/types.ts:232`] [VERIFIED `features/campaign-studio/visual-development/ui-types.ts:23`] [VERIFIED `features/campaign-studio/proposal-builder/creative-assets-actions.ts:163`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:526`]
- **Ask the Brain** is used for three non-identical evaluator scopes: a Strategy Direction/snapshot, a visual artifact, and an execution Asset. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:626`] [VERIFIED `features/campaign-studio/visual-development/art-direction.ts:177`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6.ts:472`]
- **Creative Reflection** is duplicated on the same Visual Language and can imply two different reviews even though both invoke the same action. [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:481`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:981`]
- **Proposal** appears production-like while the UI is explicitly preview-only, unsaved, and not publishable. [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:526`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1636`]
- The exact stale Strategy copy is actionable at a broad level but over-prescribes reviewing all six Directions because it does not reveal the affected section/dependency. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1720`] [INFERRED]
- Static audited interface copy is English; generated/user content uses `dir="auto"`, so Persian content is supported without shipping mixed-language static labels. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1382`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:392`]

## E. RTL and design-system drift

- The audited Campaign Studio/UI scope contains 83 physical-direction utility occurrences and 4 logical-direction utility occurrences. [VERIFIED repository utility scan]
- Worst physical-direction files are `PresentationBuilderWorkspace.tsx` (17), `components/ui/sidebar.tsx` (14), `components/ui/dropdown-menu.tsx` (11), `components/ui/button.tsx` (8), `CampaignRoadmapWorkspace.tsx` (7), `VisualDevelopmentWorkspace.tsx` (5), and `components/app/Sidebar.tsx` (5). [VERIFIED repository utility scan]
- Priority surfaces use utilities such as `left-*`, `right-*`, `ml-auto`, `pl-*`, and `pr-*`; logical equivalents should be `start-*`, `end-*`, `ms-auto`, `ps-*`, and `pe-*` when true RTL mirroring is intended. [VERIFIED repository utility scan]
- No page-level `dir="rtl"` was found on the priority surfaces; user/generated content commonly uses `dir="auto"`, and Proposal preview can set its own direction dynamically. [VERIFIED repository text search] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:148`]
- The Campaign Studio feature scope contains 86 hard-coded color-syntax occurrences; the largest concentrations are Proposal workspace (35), Campaign roadmap (27), preview fixtures (15), and templates (5). [VERIFIED repository token scan]
- The same scope contains 87 arbitrary dimension/spacing occurrences; Proposal workspace (47) and Campaign roadmap (19) are the largest sources. [VERIFIED repository token scan]
- Status badges are implemented with local maps/classes in Strategy, Visual Development, Creative Development, and Roadmap rather than one shared status primitive. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:207`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:114`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:91`] [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:60`]
- Creative Strategy uses a desktop grid with fixed minimum tracks `220px + 650-750px + 320-380px`, Visual Development uses `220px + 1fr + 390px`, and Assets uses a fixed 320px rail. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1793`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1646`] [VERIFIED `features/campaign-studio/proposal-builder/components/ProposalBuilderWorkspace.tsx:259`]
- Campaign roadmap constrains the central experience to approximately 656px while the shell remains wide; these fixed/min/max constraints explain the observed 500-700px unused regions on wide viewports. [VERIFIED `features/campaign-studio/components/CampaignRoadmapWorkspace.tsx:703`] [INFERRED]
- Creative Strategy and Visual Development cap desktop workspace height and use internal scrolling, while the Proposal preview owns a full-height canvas; the surfaces therefore have inconsistent page-scroll behavior. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:1793`] [VERIFIED `features/campaign-studio/visual-development/components/VisualDevelopmentWorkspace.tsx:1646`] [VERIFIED `features/campaign-studio/proposal-builder/components/PresentationBuilderWorkspace.tsx:1770`]

## F. Spec invariant and identity-resolution audit

- No silent `first workspace` or `first brand` default was found on the audited routes. Campaign ID comes from the route and brand is resolved from that Campaign's `brand_id`. [VERIFIED `features/admin/campaign-studio/services.ts:385`] [VERIFIED `features/admin/campaign-studio/services.ts:409`]
- The Campaign loader uses an admin client and exact Campaign ID but does not check agency/workspace membership; current safety relies on the temporary Platform Owner-only gate. [VERIFIED `features/admin/campaign-studio/services.ts:385`] [VERIFIED `features/campaign-studio/access.ts:7`]
- If Pilot access is broadened without adding campaign/workspace membership authorization, any newly allowed role could potentially load a known Campaign ID through the admin-backed service. [INFERRED]
- `brainBuildRows[0]` selects the latest campaign-scoped build after explicit ordering, preferring the first READY build; it is an artifact fallback, not a workspace/brand identity fallback. [VERIFIED `features/admin/campaign-studio/services.ts:470`]
- Visual read-model `[0]` fallbacks choose latest campaign-scoped historical/current artifacts for Reference display; they do not select a workspace or brand. [VERIFIED `features/campaign-studio/visual-development/ui-services.ts:118`]
- Creative Strategy falls back to the first campaign-and-section Direction as the working canvas when no approved Direction is present. [VERIFIED `features/campaign-studio/creative-ideation/components/CreativeIdeationWorkspace.tsx:473`]
- Evaluator scope uses ordered `.limit(1)` queries for the latest campaign-scoped Brain build, Strategy snapshot, and completed Moodboard evaluation run; exact dependency checks follow. [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:219`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:286`] [VERIFIED `features/campaign-studio/proposal-builder/evaluator-6-scope.ts:477`]
- `findReflectionDirection` orders matching USER messages oldest-first and applies `.limit(1)` to exact section/content matches; duplicate identical prompts can therefore bind a later Direction to the oldest matching message. [VERIFIED `features/campaign-studio/creative-ideation/actions.ts:210`] [INFERRED]
- No hard-coded default Campaign, workspace, brand, or user ID was found in the audited production route paths. [VERIFIED repository text search]

## Completion statement

- Completed priority-one traces: Creative Strategy six-section lifecycle, Visual Language, Key Visual, Moodboard, Creative Development Assets, execution evaluation/revision, Send to Proposal, and client Proposal assembly. [VERIFIED sections above]
- Completed priority-two trace: permission denial; partially completed: Campaign Studio cold start. [VERIFIED sections above]
- Not completed: the full five-document cold-start/Brain activation path and the full Integrated Brand Brain chat evidence/citation/conflict flow. [UNKNOWN]
- Biggest unknown: whether the connected runtime database has every latest approval/readiness/revision migration applied and therefore behaves exactly like the repository contracts; no database connection or mutation was performed. [UNKNOWN]
