---
type: llm-entrypoint
project: bextudio-platform
branch: "codex/integrate-parisa-campaign-v2"
commit: "a1ef1ac3d05c740d8a1598d65d456d6daeffd421"
generated: true
---

# LLM Context

Use this note as the entry point for repository work.

## Required reading order

1. [[Generated/Repository Map]]
2. [[Architecture]]
3. The relevant note under `Generated/Modules`
4. The relevant generated source-file notes
5. [[Risks and Actions]] for production-impacting work

## Retrieval rules

- Treat generated notes as a structural index, not as a replacement for source code.
- Follow import links to recover implementation context.
- Use `source_path` to open the authoritative repository file.
- Regenerate memory after pulls or structural changes with `npm run kb:update`.
- Do not hand-edit files under `knowledge-base/Generated`.
