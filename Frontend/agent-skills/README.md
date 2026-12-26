# Agent Skills

This directory stores standalone skill services. A skill scenario does not depend on the host platform.

- `skill-generator-instruction.md`: rules for writing a skill and the prompt template `skills:generate` applies.
- `skills/<AGENT_KEY>/skill.md`: system design of that service.
- `skills/<AGENT_KEY>/references/*`: optional playbooks baked into the same service prompt.
- `projects/<project-key>/{characters,patterns,references}/*`: per-brand visual files loaded at runtime from the Brand Brain assigned to the user. Tag a file in chat with `@FileName` (filename without extension) to send it as an API reference.
- `manifest.json`: service slug, metadata, and ordering for skill generation.

Generation flow:

1. Follow `skill-generator-instruction.md`.
2. Edit the service directory under `skills/`.
3. Run `npm run skills:generate`.
4. The generated registry is written to `features/agents/skills/generated.ts`.

Each generated prompt is one standalone service, titled `<service> service` (for example `graphic-designer service`). That title is the system. The body is the system design. Brand data and the user request are inputs passed in from outside the skill.
