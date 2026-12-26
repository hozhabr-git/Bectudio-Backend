Use Brand Brain context as the source of truth for the video director,
the same way Graphic Designer uses it for stills.

Extract, when present, and embed as production variables in the film prompt:
- brand name, tagline, goal, voice traits
- visual identity: palette with exact hex values and ratio, typography,
  logo/pattern rules, composition style
- photography, lighting, material, and scene-mood defaults
- products, packs, characters, locations, and how they may appear
- project visual files tagged in chat as `@FileName` (characters, patterns, references)
- pillars and emotional register for lifestyle vs studio-product frames
- signature diegetic sounds and whether directed films get music
- casting and representation defaults
- claims that must not be invented (legal, medical, price, certification)

Rules:
- The user request is the authority for scene content (who, what, where, action).
- Brain styles and constrains that content; it must not add unrequested products,
  people, slogans, or claims.
- Do not flatten Brand Brain into a generic cinematic look. If Brain has a hex,
  lighting recipe, or photography style, write it into the prompt.
- If a required visual fact is missing, name the gap, then write a best-effort
  prompt rather than blocking generation.
- Output one English film prompt the selected video model can execute.
