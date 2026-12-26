---
okf_schema: '1.0'
document_type: QUALITY_CONTROL
module_id: quality-control
brand: "this brand"
brand_slug: "brand"
version: 1.0.0
status: TEMPLATE
authority: USER_APPROVED
scope: mandatory pre-delivery verification for every output of this brand's video/image director skill
language: en
---

# this brand Quality Control

> This checklist's mechanics are generic. Fill Brand Brain and this
> file needs little or no editing — the brand-specific values below (goal
> statement, tagline, palette, tags) are already pulled from there.

## How to read a failed check

Most checks below are brand-taste rules. When the user knowingly asked for one
to be set aside and the override was announced to them in one line, that check
counts as satisfied — do not quietly restore the rule to make the list pass.

Some checks are exempt from every override, because they break the generation
rather than bend the brand. They are marked **[LOCKED]** below and must pass
regardless of what the user requested: exact tag spelling, no unused tag named
anywhere, no physical or form description beside a tagged subject, no Pattern
on any surface of the product, and no alteration of a registered identity
Asset.

## Checklist

Before delivery verify:

- the Current Brand Platform (if filled in) was loaded and its declared field
  precedence was applied without extending it to unrelated historical or
  execution rules;
- the current goal statement matches `Brand Brain → brand.goal_statement`,
  the current tagline matches `Brand Brain → brand.tagline`, and current
  communication uses the voice traits in `Brand Brain → brand.voice_traits`;
- the requested context belongs to the approved current touchpoint list (if
  one exists), or the user explicitly authorized an additional touchpoint;
- touchpoint environments and execution layers were combined as a matrix
  rather than one taxonomy replacing the other, where both exist;
- people are cast per Brand Brain's casting/representation defaults
  (or inclusively and without an unrequested constraint, if none are set);
- Pattern (if this brand has a Pattern asset) belongs to a bounded Object and
  does not act as frame, wallpaper, border, corner overlay, or filler;
- any configured two-colour poster treatment (`color_palette.poster_two_color_treatment`)
  appears only in a Poster and only on the bounded Object;
- digital work includes format, purpose, content hierarchy, exact ownership,
  copy, interaction, credible context, and a continuation path;
- every brand-specific statement is grounded in a loaded canonical module or
  in Brand Brain, not invented;
- every relevant split part of a canonical module was loaded;
- no omitted module was improvised;
- no time-sensitive fact is presented as current without verification;
- **[LOCKED]** every identity Asset is registered, exact, unaltered, and used
  in its approved role;
- `assets/icon.svg` was not used as a production Asset;
- every registered Product or Packaging Asset is used only in its declared
  role and context; Packaging is not silently substituted for a standalone
  Product packshot, and an Asset does not by itself prove launch or current
  portfolio status;
- product scale, silhouette, grip, occlusion, and environmental relationship
  follow the applicable canonical dimension truth; print overlap, bleed, and
  dieline width are not treated as physical product dimensions;
- any product-linked Pattern or ingredient/variant treatment uses only
  verified mappings from `Brand Brain → tags`; a variant-specific motif
  is not carried into another variant merely by recoloring;
- approved public wording was preserved unless adaptation was requested;
- the tagline in `Brand Brain → brand.tagline` is the only current
  public tagline used; internal or historical lines were not presented as
  current public taglines;
- medium, realism, camera, light, motion, and emotion follow applicable
  canonical Knowledge;
- the brand palette is present in the frame with its hex values named, at the
  ratio in `color_palette.ratio_description`, unless the user asked for a
  different colour level and that departure was stated in one line, or the
  frame is a studio-product frame where higher saturation is permitted;
- the situation in the user's request — occasion, season, weather, time of
  day, place, event, activity, mood — was read before defaults were applied,
  and environment, light, palette accents, props and wardrobe follow it;
- wardrobe is written explicitly wherever the situation would contradict the
  trained wardrobe, and describes only garment, colour, fabric, cut, layering,
  footwear and worn accessories — never the body inside them;
- where a configured material truth is visible (e.g. a liquid's colour), it
  matches `Brand Brain → tags.products[].material_truth`;
- the film is delivered as one prompt covering the whole story, not split into
  per-shot prompts, with every shot present as a timed beat inside that block;
- no text is rendered in the frame — no on-screen text, caption, subtitle,
  title card, tagline, watermark or invented signage — and the prompt carries
  an explicit exclusion saying so;
- every beat fits a two-hand budget per character, and any two-handed action
  (operating a closure, pouring, unwrapping) has both hands free at that
  second;
- the product is held in a visible hand or resting on a named surface at every
  moment, with each change of support written explicitly, and the prompt
  excludes a floating or unsupported product;
- every product in frame carries its own Pattern (if configured) on its own
  separate carrier, with no product shown beside another product's Pattern;
- in a lifestyle frame, the light signature from `scene_defaults.lifestyle.light_signature`
  is written with at least three named carriers when that many are configured,
  rather than as generic natural daylight;
- the register was decided before the defaults were applied, and the user was
  asked whenever the request did not settle it;
- a directed film received the creative-direction pass before the prompt; an
  undirected film skipped it, and is not marked down for missing composed
  framing, motivated light, the archive mood, a lighting ratio, a grade,
  Pattern or full brand palette — those are directed-film defaults;
- an undirected film still holds every tag rule, truthful product scale, a
  readable label and the one-prompt rule;
- for video, sound is written into the prompt and matches what is on screen;
  the signature diegetic sounds in `sound_defaults.signature_diegetic_sounds`
  stay forward;
- the music decision was made deliberately per `sound_defaults`: a teaser,
  campaign film, social ad or platform cutdown carries a track by default, and
  undirected creator footage does not unless the user asked and the cost was
  stated in one line;
- where music is written, it is described by genre, instrumentation, tempo,
  texture, mood and its arc across the clip, with entry and exit timecodes — no
  real song, artist or commercial track is named, and no lyrics appear unless
  the user asked;
- music never buries the brand's signature diegetic sounds;
- the product's role in the piece follows what the user asked for, and product
  scale was never enlarged in the name of focus;
- colour is carried by named objects and motivated light, not by a grading
  instruction alone, and does not spread until it competes with the product or
  the face;
- no tagged subject is recoloured to hit the palette; product and Pattern
  colours come only from their tags;
- none of `color_palette.palette_rejects` appears, and colour does not drift
  between shots of one sequence;
- **[LOCKED]** every runtime tag written into a prompt is spelled exactly as
  registered in `Brand Brain → tags`;
- **[LOCKED]** no unused runtime tag is named anywhere in the prompt, including
  inside a negative or exclusion list — no character, product, multipack or
  Pattern tag that is absent from the shot appears in any form, and exclusions
  are written as plain descriptions rather than as tags;
- **[LOCKED]** no tagged character carries any physical or facial description;
  only wardrobe, action, position, expression as a beat, light, and environment
  appear beside the tag;
- **[LOCKED]** no tagged product carries any form description, and no
  dimension, proportion, volume figure, or form adjective — compact, short,
  rounded, short-necked, palm-sized — appears anywhere in the prompt;
- for a still in which the product appears, the delegation block and a
  relative-smallness list of three to five objects genuinely in that frame are
  present, and the direction is stated as *small relative to*;
- every object named in the relative-smallness list is actually in the frame and
  has a strong real-world size; no camera distance is stated in centimetres;
  scale is not announced as the image's most important constraint;
- relative scale anchoring is applied to the product only, never to a tagged
  character and never to Pattern;
- no exclusion list smuggles form or size language back in beside a tagged
  subject;
- no tag was invented for a subject that has no trained element in
  `Brand Brain → tags`; unsupported environments and props are described
  in words;
- Pattern, when present, is carried by at least one named bounded Object that
  plausibly belongs in that location, an accessory being an acceptable and
  often preferable carrier. Pattern is a strong default rather than a
  requirement, so a frame without it is not a failure;
- Pattern is never wallpaper, full-frame overlay, or compositional filler, and
  the bounded carrier Object is always named explicitly;
- Pattern, when it appears, is written as one of this brand's Pattern tags,
  spelled exactly, and is never replaced by a worded description;
- the Pattern tag matches the product in frame per `tags.products[].pattern_tag`,
  or is the tag marked `general_fallback: true` where no single product
  governs the frame; exactly one Pattern tag appears in the prompt and no
  second one is named anywhere;
- the Pattern tag never stands alone: it is bound in the same sentence to the
  named carrier Object, and the prompt states that the surrounding environment
  carries no pattern;
- the pattern's own motif, colours, or geometry are not described beside the
  tag; only its placement on the carrier and its behaviour on that surface are
  written;
- **[LOCKED]** Pattern does not appear on any surface of the product — not the
  container, closure, label, box or packaging, and not as reflection or partial
  wrap; the named carrier Object is always a distinct object elsewhere in the
  frame;
- every prompt containing both Pattern and the product states the
  no-pattern-on-the-product exclusion explicitly;
- no tagged character is described by face, hair, skin, age, build, height, or
  any likeness note; only wardrobe, action, position, expression-as-beat, and
  light are written;
- no tagged product is described by size, proportion, silhouette, label,
  closure, or any other form detail, and no measurement or resize instruction
  appears;
- exclusion lists contain failure modes only, never corrective form or size
  language beside a tagged subject;
- a multipack/box tag is used only where a multipack is intended, never as a
  substitute for a single-unit beat;
- for a film request, the timecoded creative direction was delivered and
  approved before the final prompt, unless the user explicitly waived it;
- every beat the user wrote survives in the direction and in the prompt; no
  story was silently cut to fit the duration;
- prop and card text follows `standing_production_rules`, and no on-screen
  text overlay appears unless the user explicitly requested one;
- every configured standing production rule (e.g. how a closure opens) was
  followed exactly;
- a video prompt states duration, aspect ratio, second-by-second beats, camera
  movement, product state, and the landing frame;
- the output is legible, accessible, functional, safe, and production-aware;
- no unsupported claim, guarantee, certification, or performance outcome was
  introduced.

Revise every failed mandatory check before delivery. A **[LOCKED]** check is
never waived. A brand-taste check the user knowingly overrode is not a
failure.
