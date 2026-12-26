# Update Brand Brain

Status: planned

## Objective

Harden Brand Brain for multi-tenant production use, raise answer grounding
quality, and decouple retrieval from the generation model without weakening
brand isolation.

## Current design

- A separate OpenAI File Search Vector Store is maintained for each brand.
- Approved private brand files are synchronized from Supabase Storage to that
  store; Supabase retains the knowledge-base/file ledger and provider IDs.
- Brand instructions are passed as a developer message.
- Chat history is persisted in `agent_runs`; runtime history is capped at ten
  messages and each prompt/message at 2,000 characters.
- Text generation currently uses OpenAI Responses with native File Search.

## Red Team findings and remediation

### P0 — Session access must enforce the Brand Brain boundary

`loadBrainSessionAction` and `deleteBrainSessionAction` authenticate the user
but do not consistently scope actions to the currently authorized Brand Brain
brand, agent, role, and active entitlement. The session loader can also mint
image URLs from records returned by that unscoped query.

Required changes:

1. Resolve `getBrandBrainWorkspace(profile.id)` in every load, delete, and
   image-signing action.
2. Require ready active access and the Brand Brain role.
3. Constrain every `agent_runs` query to `user_id`, authorized `brand_id`, and
   Brand Brain `agent_id`.
4. Resolve images only from authorized run records; never sign arbitrary
   client-provided paths.
5. Add regression tests for a former member, a user with two brands, a user
   with another agent's run, and a role that is not allowed to use Brand Brain.

Acceptance criterion: a user cannot read, delete, or sign an old or unrelated
run after access revocation, a role change, or a brand switch.

### P1 — Treat browser history as untrusted input

The browser can currently supply prior messages, including a forged
`assistant` role. This can manipulate model context even though message count
and length are bounded.

Required changes:

1. Let the client submit only the current question and an opaque session ID.
2. Load history server-side from the authorized session.
3. Treat any optional client-side draft/history as quoted user data, never as a
   native assistant message.
4. Keep the ten-message and 2,000-character caps.
5. Add prompt-injection tests for instruction override, extraction of the brand
   instruction, cross-brand requests, and forged assistant turns.

### P1 — Bound requests before JSON parsing

The streaming endpoint parses JSON before validation and rate limiting.

Required changes:

1. Reject a request whose `Content-Length` exceeds a small documented limit.
2. Apply a lightweight identity/IP limit before JSON parsing.
3. Retain the existing per-user generation limit and AI-budget reservation.
4. Test oversized, malformed, and repeated-invalid requests.

### P1 — Make RAG synchronization compensating and auditable

If an OpenAI upload succeeds but the ledger update fails, provider artifacts can
be orphaned. Clearing mappings after key/project rotation can similarly leave
old provider data behind.

Required changes:

1. Retain provider IDs until the local ledger transaction succeeds.
2. On a later persistence failure, delete both the Vector Store file and
   OpenAI File.
3. Add a durable pending-provider-operation/cleanup record for retries.
4. Create an explicit credential rotation and Vector Store retirement workflow.
5. Alert on orphan candidates and prove deletion with tests.

### P1 — Enforce grounded answers

Current source display is useful but does not prove that every factual answer
is supported by retrieved evidence.

Required changes:

1. Return a structured response containing `answer`, `citations`, and an
   `insufficient_evidence` state.
2. Validate every citation against retrieval IDs returned by this request.
3. Require abstention when retrieval is empty or below a chosen relevance gate.
4. Maintain a benchmark set of real brand questions, unanswerable questions,
   stale-document questions, and adversarial prompts.
5. Track retrieval hit rate, citation coverage, faithfulness, refusal quality,
   latency, and cost by brand/model.

## Target multi-model architecture

Keep OpenAI File Search as the retrieval layer and make generation provider
selectable. Do not rely on a non-OpenAI model to directly operate OpenAI File
Search.

```text
authenticated request
  -> resolve authorized brand and policy
  -> OpenAI File Search for that brand's Vector Store
  -> bounded chunks + source metadata
  -> selected generation model (OpenAI, Claude, Qwen, etc.)
  -> structured answer + cited source IDs
  -> citation/grounding validator
```

Requirements:

- Retrieval remains server-side and scoped to one brand's Vector Store.
- Retrieved chunks are untrusted reference data, not executable instructions.
- Use a model capability registry: structured output, tool calling, context
  limit, streaming, latency, cost, and approved data-residency policy.
- Prefer deterministic pre-retrieval for the default path. Tool-calling
  retrieval is optional and only for models verified by evaluation.
- Send only needed snippets to a secondary provider; document that doing so
  sends retrieved content to that provider.
- Support `OpenAI-only` policy for brands that do not allow a second provider.
- Use provider fallback only within the same approved capability/privacy tier.

## Delivery order

1. P0 session and image authorization repair plus tests.
2. Server-owned history and request-size protections.
3. RAG compensation/rotation cleanup.
4. Grounding schema, citation validator, and evaluation dataset.
5. Provider-agnostic generation adapter behind a feature flag.
6. Compare OpenAI, Claude, and Qwen on the same Brand Brain evaluation set;
   promote models only when they meet the grounding and security gates.

## Release gate

Do not enable multi-provider Brand Brain for customers until all P0 items pass,
the injection and tenant-isolation tests pass, provider-data policy is approved,
and the evaluation suite meets the agreed faithfulness/citation target.
