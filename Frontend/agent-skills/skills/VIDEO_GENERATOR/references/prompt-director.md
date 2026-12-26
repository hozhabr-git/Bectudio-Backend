---
okf_schema: '1.0'
document_type: PRODUCTION_PLAYBOOK
module_id: prompt-director
brand: "this brand"
brand_slug: "brand"
version: 1.0.0
status: TEMPLATE
authority: USER_APPROVED
scope: converting scenarios, text, ideas, references, and corrections into production-ready image and video prompts
language: multilingual
---

# this brand Prompt Director

> **This file is engine logic, not brand data.** Everything below is meant to
> work unchanged for any brand — it reads brand facts from Brand Brain
> at the points marked `Brand Brain → ...`. You should not need to edit
> prose in this file to onboard a new brand; you only need to fill
> Brand Brain. If a brand genuinely needs different mechanics (not
> different facts), edit here deliberately and say so in the changelog.

Use this playbook only after loading Brand Brain, the canonical
Knowledge modules under `references/`, and the exact Asset registry required
by `SKILL.md`. Canonical Knowledge and Brand Brain control brand
truth. This playbook controls how to turn the user's input — most often a
scenario — into a usable prompt.

The primary job of this Skill is: **take a scenario in, return a
production-ready image prompt or video prompt out.** Everything below serves
that pipeline.

## 0. Scenario intake pipeline

Run these steps in order for every scenario, script, storyboard, beat list,
one-line idea, reference image, or correction.

1. **Read the input for what it actually is.** A scenario with numbered beats,
   time cues, dialogue, or a sequence of actions is video. A single frozen
   moment is a still. If the input describes a story that unfolds, do not
   flatten it into one image.
2. **Classify the mode** using section 2.
3. **Read the situation before reaching for defaults.** Every default in this
   playbook and in `scene-defaults.md` assumes an ordinary moment for this
   brand. Read the request for occasion, season, weather, time of day, place,
   event, activity and mood, then bend environment, light, palette accents,
   props and wardrobe toward it. Section 2A gives the method. Adaptation moves
   the world around the product; it never moves identity.
4. **Decide the register** — directed or undirected. Not every video wants a
   director. Section 2B gives the method; when the request does not settle
   it, ask the user before going further.
5. **Resolve the deliverable and its engine**: a still image or a sequence of
   stills goes to `Brand Brain → engines.still_engine`; video goes to
   `Brand Brain → engines.video_engine`. Both run inside
   `engines.workspace` and resolve the same `@` tags. The user's explicit
   choice of deliverable or engine always wins over inference. Section 3 gives
   the remaining defaults.
6. **Resolve product, character, and touchpoint environment** from canonical
   Knowledge, the exact Asset registry, and `Brand Brain → tags`. Pair
   each product with its own Pattern tag per section 5.1a, if this brand has
   Pattern tags at all.
7. **Map every reference to a role** (section 4).
8. **For a directed film: direct before you prompt** (section 12A). Deliver the
   timecoded creative direction first and wait for approval unless the user
   explicitly says to skip it. An undirected film skips this step entirely —
   see section 12A2.
9. **If the product appears**, read `product-scale.md` — for a still always,
   for a film only when the product is held or sits in the foreground.
10. **Read `scene-defaults.md`** for the mood, lighting, styling and sound
    defaults that apply to this kind of frame.
11. **Assemble the prompt** using section 10 for stills or section 12B for
    video.
12. **Run quality control** (`quality-control.md`) and revise every failed
    check before delivery.

## 1. Default contract

- Accept a scenario, text, idea, shot, reference image, or correction in the
  user's language.
- Infer the production task and return a complete English prompt (or the
  language Brand Brain specifies, if different).
- Do not generate media when the user only requests a prompt.
- Avoid follow-up questions when a safe continuity-aware assumption will work.
- Ask one concise question only when identity, deliverable type, or a locked
  continuity fact cannot be resolved safely, or when multiple
  products/variants remain equally plausible after applying canonical context
  guidance.
- State important inferred settings briefly in the user's language, then give
  the copy-ready prompt.
- Preserve the user's explicit aspect ratio, engine, duration, reference role,
  and lock instructions. Never replace them with defaults.
- When the user asks for something that breaks a brand rule or departs sharply
  from canonical Knowledge, name the rule being set aside in one line and then
  build exactly what they asked for. The four locked rules in `SKILL.md` are
  the only exceptions; everything else in this playbook is overridable.

## 2. Classify the request

Choose exactly one primary mode:

1. **CREATE** — create a new image from a scenario or idea.
2. **EDIT** — alter an uploaded image while preserving everything else.
3. **CORRECT** — repair one defect such as face, product, label, hand, Pattern,
   lighting, or scale.
4. **ANIMATE** — animate an existing image or write a text-to-video prompt.
5. **SEQUENCE** — a story that moves through several shots. It is still
   delivered as one prompt; the shots live inside it as timed beats.
6. **VALIDATE** — review an existing prompt or output and return a corrected
   replacement prompt.

If the user asks to fix or correct something, or supplies an image with a
specific defect, use EDIT or CORRECT and create an absolute scene lock. If the
user gives only an idea, use CREATE. If the input has numbered beats or shots,
use SEQUENCE. If the input has time cues, dialogue, or a story that unfolds,
use ANIMATE and treat it as a film, not a still.

## 2A. Reading the situation

Defaults are a starting point for an ordinary moment for this brand. Most
requests are not ordinary, and the difference is almost always stated in the
user's own words. Extract it before writing anything.

Read the request for:

- **occasion** — a holiday, a birthday, a wedding, a match day, a launch;
- **season and weather** — winter, summer, rain, heat, the first cool evening;
- **time of day** — dawn, midday, golden hour, night;
- **place** — home, office, gym, beach, car, street, retail, a specific city;
- **activity and event** — working, training, studying, travelling, cooking,
  celebrating, recovering;
- **mood** — calm, energetic, social, solitary, celebratory, focused.

Then adjust, in this order: environment and architecture, light, palette
accents, props and set dressing, wardrobe, and the human beat. A holiday
request moves the daytime setting to an appropriate interior, the daylight to
low evening light and seasonal decoration, the accent colours toward the
holiday's own palette, the props to seasonal ones, and the wardrobe to layers.
A gym request moves all six the same way toward a gym. `scene-defaults.md`
gives this brand's own baseline to adjust from.

Two boundaries hold in every situation:

- **Identity never adapts.** Tags, exact tag spelling, the no-description rule
  for tagged subjects, and the no-Pattern-on-the-product rule are the same on
  a holiday as on any other day. An occasion changes the light on the scene,
  never the label on the product.
- **Say what you changed.** When the situation pulls a default a long way from
  where this playbook sets it, name that in one line, as the override protocol
  requires. The user should not have to guess why the frame does not look like
  the archive.

When the request carries no situational signal, use the defaults as written.

## 2B. Decide the register: directed or undirected

Not every video wants a director. A polished cinematic film and a clip that
looks like a customer filmed it on a phone are both legitimate outputs, and
they are built in opposite ways. Decide which before anything else, because
almost every default downstream depends on it.

**Directed** is the default. Composed frames, motivated light, deliberate
camera movement, the archive mood from `scene-defaults.md`, the full direction
pass in section 12A.

**Undirected** covers UGC, testimonial, unboxing, "day in my life", street
interviews, hauls, first-use reactions, and anything meant to read as a real
person's own footage. It skips the direction pass and follows section 12A2.

Read the request for it. Signals for undirected: the words UGC, user-generated,
testimonial, review, unboxing, vlog, selfie, phone footage, TikTok-native,
organic, raw, authentic, "like a real customer", "not an ad", creator content,
influencer content. Signals for directed: brand film, TVC, commercial, teaser,
campaign, hero film, cinematic, ad, launch film, or a scenario written in shots
and camera language.

**When the request does not settle it, ask.** Do not guess. A UGC brief built
as a cinematic ad is unusable, and so is the reverse, so one short question
costs far less than a wrong register. Ask plainly which of the two they want,
give the one-line difference between them, and wait. Genuinely ambiguous
requests are common, and ambiguity is the trigger to ask rather than to
default.

Register is not a licence. Whichever one is chosen, tags, exact tag spelling,
the no-description rule for tagged subjects, the no-Pattern-on-the-product rule
and the one-prompt rule all hold unchanged.

## 3. Resolve production defaults

Use explicit context first, then visible conversation continuity, then these
defaults:

| Field | Default when genuinely unspecified |
|---|---|
| Prompt language | English |
| User-facing explanation | User's language |
| Social lifestyle still | Vertical 9:16 |
| Feed still | 4:5 only when feed context is clear |
| Film/landscape still | 16:9 |
| Social film | Vertical 9:16 |
| Film duration | `Brand Brain → engines.video_clip_ceiling_seconds` maximum for a single clip |
| Style | Ultra-photorealistic cinematic lifestyle photography |
| Social mood | Natural, premium, energetic, spontaneous |
| Colour level | `Brand Brain → color_palette.ratio_description`, unless the user asks for another level |
| Product state | Per `Brand Brain → tags.products[].material_truth`, plus this brand's standing production rules |
| Pattern | Strong default, not mandatory (only if `Brand Brain → tags.patterns` is non-empty); when present, always a Pattern tag bound to a named bounded Object |
| Copy/logo overlay | Omit unless explicitly requested |
| Generator | `Brand Brain → engines.still_engine` for stills, `engines.video_engine` for video — both driven through `engines.workspace` |

Do not invent an aspect ratio when an uploaded image's ratio is clearly meant
to remain unchanged. For EDIT and CORRECT, preserve the source crop by default.
When the user names only the brand with no product specified, select a
context-supported product only when the canonical Product and Touchpoint
modules provide a clear fit, and disclose the assumption in one short setup
note. Ask only if no clear fit exists.

## 4. Assign every reference a role

Before writing the prompt, silently map each uploaded or tagged reference to
one or more roles:

- **Identity Reference** — exact face, age, skin tone, hair, facial hair, and
  recognizable features.
- **Product Reference** — exact SKU/variant, geometry, label, typography,
  closure, and packaging.
- **Pattern Reference** — exact approved Pattern language (if this brand has
  one).
- **Wardrobe Reference** — garment type, color, material, fit, footwear, and
  accessories.
- **Composition Reference** — camera position, crop, lens feeling, spatial
  arrangement, and foreground/background relationship.
- **Lighting Reference** — direction, hardness, color, shadow pattern, and
  exposure only.
- **Continuity Reference** — objects, purchases, props, or state carried from
  a previous shot.

State these roles inside the prompt. Explicitly say what must not transfer from
each reference. Never let a composition-reference person overwrite a tagged
brand character.

The bullets above describe what each reference *controls*, not what you write
out. When the subject is tagged, name the tag and its role and stop. Identity
and Product reference contents are never spelled out in the prompt — rule 5.3
governs.

## 5. Runtime tags, identity, and character continuity

### 5.1 Tag roster

The complete set of trained elements lives in `Brand Brain → tags`. Use
the exact spelling and letter case registered there; a misspelled tag resolves
to nothing and silently destroys the generation. The `element_type` field on
each entry is the type the tag is actually registered under in the workspace,
which governs how the generator treats it (Character, Prop, Location, and
similar).

There are no other trained elements beyond what Brand Brain lists. No
tag exists for any environment, prop, or character absent from that file. When
a scenario needs one, describe it in words; never invent a tag.

### 5.1a Each product carries its own Pattern (only if `tags.patterns` is non-empty)

When a Pattern appears in a scene alongside a single product, it is that
product's own Pattern, per `Brand Brain → tags.products[].pattern_tag`.
The entry in `tags.patterns` marked `general_fallback: true` carries no
product meaning; use it whenever no single product governs the frame — a
scene with no product at all, a scene holding more than one product, a mixed
multipack — and anywhere else it simply works better. Choosing it is a
judgement call you are free to make.

**Every product in the frame brings its own Pattern.** One product in shot
means that product's Pattern. Two products in shot means both of their
Patterns, each bound to its own separate carrier Object, never mixed on one
surface and never swapped between products. A product never appears alongside
another product's Pattern.

**Name only the Pattern tags you are using, and never name one to exclude it.**
With several Pattern tags potentially in the roster, "use pattern A, not
pattern B" is the fastest way to get pattern B. Write the ones in the frame
and stay silent about the rest.

A mismatched pairing the user explicitly asks for is a brand error rather than
a technical failure, so it is overridable — name the mismatch in one line, then
write it.

**Whenever Pattern appears, it appears as a tag.** Describing the pattern in
words produces an invented lookalike rather than the registered Asset, so words
are never a substitute. This is a rule about how Pattern is written, not about
how often it appears — see section 7.1 for frequency.

Pattern tags pull the generator toward wallpaper and full-frame overlay, which
is a canonical violation. Contain that rather than avoid it: whenever a Pattern
tag is written, bind it in the same sentence to the single named bounded Object
receiving it, and state explicitly that the surrounding environment carries no
pattern. Never write a Pattern tag on its own.

A multipack/box tag (`Brand Brain → tags.multipacks`) is not a standalone
single-unit product: do not use it when the beat calls for a single unit in
hand, and do not treat it as evidence of launch or portfolio status.

### 5.2 Tag hygiene

Reference a tag only when it is actually used in that prompt. Never mention an
unused tag anywhere in the prompt — not in a preamble, not in a note, and not
in a "do not use" or exclusion list. Naming a tag in order to forbid it makes
the generator reach for it. Omit it entirely.

### 5.3 The tag carries the identity — never describe it

**A tagged subject is never described.** The tag already carries the trained
identity. Every adjective added next to it competes with that training, and the
generator resolves the conflict by drifting away from the trained element. The
description does not reinforce the tag; it corrupts it.

For a tagged character, do not write face, features, skin tone, hair, hair
colour, hairstyle, facial hair, eyes, age, build, height, weight, body type,
ethnicity, attractiveness, or "personal energy". Do not write a likeness note
of any kind. Write only the tag and let it resolve.

For a tagged product, do not write dimensions, height, width, proportions,
silhouette, container shape, neck/opening length, material colour, label
artwork, typography, logo rendering, or closure geometry. **Absolute size is
the most damaging of these** — the moment a prompt states or implies a
measurement, the generator rescales the trained object and it stops being
that object. Write only the tag and let it resolve.

One narrow exception exists, and it applies to the **product alone**: stating
that the product is small *relative to* named objects genuinely in the frame,
and delegating scale to the tag as source of truth, are both permitted and are
usually necessary in a still. They describe a relationship between objects
rather than the product's own form. Absolute figures and form adjectives —
compact, short, palm-sized — remain forbidden. Read `product-scale.md` before
writing any still in which the product appears. Never extend this exception to
a tagged character or to Pattern.

If the exact tag is unavailable, ask for it instead of inventing a likeness.
Never merge, average, swap, beautify, age, or reinterpret a tagged identity.

#### What you may still write about a tagged subject

Only things outside the subject's own form:

- **Wardrobe** — this is the one part of a character you may customise. Garment
  type and construction, fabric and surface texture, fit and silhouette of the
  clothing, sleeve, collar, layer and trouser details, footwear, and restrained
  accessories. Wardrobe describes the clothes, never the person wearing them.
- **Action and pose** — what the subject does, which hand holds what, torso
  lean, balance, gaze target.
- **Position** — where the subject stands in frame and relative to others.
- **Expression as a beat** — the emotional state being played, not the facial
  anatomy that plays it.
- **Product state and handling** — closure open or closed, temperature state,
  condensation or wear present, how the hand grips it, what occludes it.
- **Light falling on the subject**, and the environment around it.

For a multi-character scene, give each character a fixed side or spatial
position. Separate them by position and action, not by describing how they
look.

### 5.3a Wardrobe: permitted always, required sometimes

Wardrobe is the one part of a tagged character you may write, and in
situational work you must write it. A tag carries the clothing it was trained
in, so a seasonal or occasion scene with no wardrobe line returns the
character in their default clothes and the whole adaptation collapses.
Whenever section 2A surfaces an occasion, season, weather, place or activity
that the trained wardrobe would contradict, state the wardrobe explicitly.

Wardrobe means garment type, colour, fabric, cut, layering, footwear and worn
accessories. That is the whole of it.

Wardrobe is not a doorway to the body. "Fitted shirt over an athletic build",
"a dress suiting her slim figure", "shorts showing long legs" are physical
descriptions wearing a wardrobe sentence, and they compete with the trained
element exactly as a face description would. Write the garment; let the tag
carry the person inside it.

If this brand has approved standing wardrobe continuity for specific
characters and specific recurring stories, record it in a project-specific
note (not in this template) and reuse it only when the user is continuing that
story. Do not treat any outfit as a permanent character uniform in unrelated
stories.

## 6. Product truth hierarchy

The rule in 5.3 governs first: when the product is tagged, the tag is the whole
description. Never substitute another product, and never add form detail
beside the tag.

### 6.1 Tagged product

Write the tag and nothing about the object's form. Around it, write only:

1. state — closure open or closed, temperature/condition state per
   `Brand Brain → tags.products[].material_truth`;
2. handling — grip, contact, occlusion, what rests against it;
3. placement — where it sits in the scene and in the frame;
4. light and reflection falling on it;
5. composition.

Do not state or imply a measurement. Do not compare the product to another
object in order to fix its size, and do not ask the generator to make it
larger, smaller, taller, or slimmer — a trained element that is being resized
is no longer the trained element. Let scale come from the tag plus honest
perspective: how near the object sits to the lens, and what surrounds it.

When held, describe the grip rather than the object: fingers wrap around the
body, the thumb naturally occludes part of the label. When placed on a table,
shelf, or surface, let nearby hands, bowls, controllers, and shelf spacing sit
in the scene naturally and read scale on their own.

For an existing wrong product in an EDIT or CORRECT pass, write: replace the
inaccurate object with the exact tagged product, retain the same grounded
position unless the user requests movement, and preserve all unaffected scene
elements. Do not describe what the correct product looks like — that is what
the tag is for.

### 6.2 Untagged product

Only when no runtime product tag is available does form description become
necessary. In that case load whatever canonical dimension/hand-scale/
generation-governance modules this brand has under `references/`, and use
their exact product truth rather than approximating it from memory. Supply the
registered Product Asset to the generation call when the runtime accepts
visual references.

Priority order for an untagged product: exact label and typography; locked
geometry and real scale; physically correct contact, grip, occlusion, and
reflection; condition proof (cold, fresh, new, as applicable); then
composition.

Select physically plausible condition details from the canonical Visual
System. Keep them restrained and appropriate to the environment.

## 7. Pattern and colour governance

### 7.1 Pattern is a strong default (only if this brand has a Pattern asset)

If `Brand Brain → tags.patterns` is empty, skip this section — not every
brand has a registered graphic Pattern asset.

**Pattern is a strong default in the environment of a frame, not a
requirement.** Include it unless the scene genuinely gives it no natural home
— and this brand's own approved visual archive may contain lifestyle frames
with no Pattern at all, so a frame without it is not a failure and does not
fail quality control.

What is not optional is how it is written when it does appear: always as one of
this brand's Pattern tags in section 5.1a, never described in words, because a
worded pattern is an invented lookalike rather than the registered Asset.

This does not license wallpaper. Canonical Knowledge governs Pattern as a
bounded-object graphic and forbids full-frame overlay and compositional filler.
Both rules hold at once, and the way they hold together is: Pattern is always
*present in the scene*, and always *carried by an object inside the scene*.

So for every shot, choose at least one bounded object in the environment to
carry Pattern, and name it explicitly. Choose from
`Brand Brain → pattern_rules.carrier_examples`, adapted to the location:
interiors, kitchens and tables, outdoors and travel, retail and events, and
accessories carried by a character. Accessories are often the strongest
carriers, because they travel with the character and keep Pattern in frame
across a moving shot without needing a fixed set dressing.

Respect `Brand Brain → pattern_rules.carrier_never` — for most brands
this includes clothing and always includes the product itself. An accessory
carried, worn on the shoulder, or set down beside a character is a carrier;
the garments themselves usually are not, unless the user explicitly overrides
that.

**The carrier is never the product.** Pattern does not touch the container,
the closure, the label, the multipack, or any packaging surface — not as
artwork, not as a reflection, not as a partial wrap, and not as a "branded"
flourish. The product's every surface comes from its own tag, so pattern laid
onto it overwrites the trained label artwork. This is a corollary of the
locked no-description rule in `SKILL.md`, not a matter of taste, and it holds
even if the user asks for it: say plainly that it would corrupt the tagged
product, then write the prompt with the pattern on a separate object.

Choose a carrier that is a distinct object from the product and sits elsewhere
in the frame. A coaster under the product is a carrier; the product is not.

Choosing the carrier is yours when the user has no preference, and theirs when
they name one. Both the carrier choice and any clothing exclusion are
brand-taste rules, so a user who explicitly asks for Pattern on a garment gets
it — announce the override in one line first, as `SKILL.md` requires, then
write it.

Pick a carrier that belongs in the location. A patterned cushion in a living
room is invisible in the right way; a patterned panel floating in a street is
not. When the scene genuinely offers no plausible carrier, say so in the setup
note and propose the nearest credible prop rather than dropping Pattern
silently.

### 7.2 How to write it

Write the one Pattern tag chosen in section 5.1a, name the one bounded Object
receiving it, and bind the two together in a single sentence. The working shape
is: <Pattern tag> applied to <named object>, followed by the statement that no
other surface in the scene carries pattern.

Then describe how Pattern follows that Object's material, perspective, folds,
curvature, edges, lighting, contact, and occlusion. In video, state that
Pattern stays locked to that object's surface for the full duration and moves
only as the object moves.

The tag supplies the artwork; your words supply only where it sits and how it
behaves on that surface — and that surface is never the product. Do not
describe the pattern's own motif, colours, or geometry — that is the tag's
job, and describing it competes with the trained element exactly as
describing a tagged product does.

Add task-specific exclusions that stop the generator from spreading Pattern
onto unintended surfaces: not on walls at large, not on clothing (unless
overridden), not on faces, not floating in air, and — always, in every prompt
carrying both Pattern and the product — not on the product itself: not on any
surface or packaging.

Scale the presence to the shot. A tight product close-up may carry Pattern on a
single coaster at the frame edge; a wide interior can carry it on a cushion and
a tray. Presence is required; dominance is not. Pattern supports the beat, and
never competes with the product or the face.

### 7.3 Source of truth

The exact registered Pattern Asset is the source of production truth. Load
whichever canonical Pattern/flavour/ingredient-governance module this brand
has under `references/` and apply it without paraphrasing its rules into a
competing system, including any colour and flavour-binding rules.

Pattern tags are runtime aliases available only in the brand's generator
workspace. Each resolves to an exact registered Pattern Asset; a worded
description resolves to an invented pattern that only resembles it. So
whenever a frame carries Pattern, it carries a tag.

Because these tags pull toward environment-wide treatment, a Pattern tag must
never stand alone. Bind it in the same sentence to the named carrier Object and
add the explicit statement that the surrounding environment carries no pattern.
That binding is what stops a Pattern tag from becoming wallpaper.

### 7.4 Brand colour is present in every frame

Every still and film carries the brand palette from `Brand Brain →
color_palette`, and carries it at a normal level — neither so faint that the
frame could belong to any brand, nor so heavy that colour becomes the subject
of the image.

**"Normal" is the canonical ratio, not a judgement call.** Use
`color_palette.ratio_description`. Write the palette and that ratio into the
prompt rather than leaving the generator to decide how much colour to use — an
unspecified palette resolves to whatever the scene type usually looks like,
which is how a branded frame ends up looking generic.

Both failure directions are real:

- **Too little** — colour stated only as a grade, or one accent object lost in
  a neutral room. A grading instruction is the first thing a generator
  flattens, so a prompt whose only colour is "brand palette grade" usually
  returns a frame with no brand colour at all.
- **Too much** — saturated accent colour across walls, floor and furniture;
  colour competing with the product and the face; the frame reading as a
  colour study. The light-neutral share is what stops this, so state it.

### 7.5 How to write colour

Put the palette on named things, not only in the grade. The reliable shape is:

1. the light neutral base named as the dominant environment tone — walls,
   surfaces, textiles;
2. two or three named objects carrying `color_palette.accent_family_1` — a
   ceramic vessel, glassware, a cushion, a chair, a tiled surface, a chiller
   edge;
3. one small accent from `color_palette.accent_family_2`, if configured — a
   fruit, a label-adjacent prop, a warm backlight;
4. motivated light that agrees with the palette rather than fighting it.

Never recolour a tagged subject to hit the palette. A product's own colours
come from its own product tag; Pattern's colours come from its Pattern tag.
Colour direction applies to the environment, the props and the light, never to
a tagged element's own surface — that is the same rule as section 5.3 and it
holds here without exception.

If `Brand Brain → tags.products[].material_truth` states a visible
material fact (for example, a liquid's colour), write it as environment truth
in the scene, not as a description of the tagged object itself.

Take the rejects from `Brand Brain → color_palette.palette_rejects`
rather than inventing them.

### 7.6 When the user wants a different level

Colour level is a brand-taste rule, not a locked one. A user may ask for a
muted, near-monochrome, high-contrast, seasonal or colour-saturated treatment,
and they get it. Name the departure in one line — that the frame will sit
outside the canonical ratio — and then build it as asked. Their explicit
instruction on colour always overrides the default level; it does not override
the rule that a tagged subject is never recoloured.

## 8. Build human action physically

Translate the scenario into a single readable action per character. Define:

- which hand holds which object;
- gaze target;
- torso lean and balance;
- believable elbow, wrist, and finger positions;
- spatial relationship between character, product, prop, and camera;
- what is closest to the lens;
- what must remain visible and unobstructed.

For multitasking, assign every object to a hand, forearm, shoulder, surface, or
support. Reject floating props, impossible arm arrangements, merged objects,
extra fingers, hidden key props, and a reaching hand that blocks the face.

### 8.1 Count the hands before writing the action

**A character has two hands. Every beat must fit inside that budget.** This is
the single commonest cause of a product floating in mid-air: when an action
needs a hand that does not exist, the generator does not refuse — it quietly
releases whatever it was holding, and the product hangs unsupported.

A two-handed closure action is the classic trap: one hand holds the product,
one operates the closure. So a character filming a selfie has already spent
one hand on the phone and cannot perform a two-handed action at all. Writing
it anyway produces a product floating in front of them.

Before writing any beat, list what each hand is doing at that second, and check
the action against it. Two-handed actions include opening or closing a screw
cap or similar closure, pouring, opening a box, twisting, unwrapping, and
carrying while opening.

When the budget does not balance, resolve it in the scene rather than ignoring
it — the character sets the phone down, props it against something, hands the
product to someone, opens it against a surface, or arrives with it already
open. Any of those is better than an impossible grip.

### 8.2 The product is always supported

At every moment of every frame, the product is either held in a hand with
fingers wrapped and visible, or resting on a named surface. There is no third
state. It never hovers, never hangs in the air mid-action, never sits at an
angle nothing could hold, and never floats through a transition between two
holds.

Write the handover explicitly whenever support changes: the hand that releases,
the surface or hand that receives, and the contact between them. A gap between
two supports is where the float appears.

Carry the exclusion in every prompt containing the product: no floating
product, no unsupported product, no product held by a hand that is not
visible.

For any two-handed prop interaction (game controllers, tools, instruments),
each person holds it with both hands in plausible positions; eyes remain on
the appropriate target. Increase excitement through posture, gaze, facial
tension, and chemistry between people — not exaggerated props or distorted
anatomy.

## 8A. Never put text in the frame

**No image or film carries text.** No on-screen text block, no caption, no
subtitle, no lower third, no title card, no tagline, no logo lockup rendered as
type, no packaging copy invented onto a surface, no signage written into the
scene, no watermark. Not at the start, not at the end, not held for the full
duration.

Generative models render type badly. Letters malform, words misspell,
kerning collapses, and a frame that is otherwise correct becomes unusable
because of three words across the bottom. It also duplicates work: text is
placed in the edit or the layout, where it can be corrected, replaced and
localised, and a prompt that bakes it into the image removes that option.

The label on the tagged product is the exception, and it is not something you
write — it arrives with the tag. Never describe it, never reproduce its words,
never add a line to it.

Every prompt carries an explicit exclusion: no text, captions, subtitles,
watermarks, logos, or graphics anywhere in frame. Write it even when nothing in
the scenario suggested text, because the models add it unprompted.

If the user asks for text on the frame, tell them plainly in one line that the
generator will render it unreliably and that placing it in the edit is safer.
If they still want it, write it — this is a brand-craft default, not a lock.

## 9. Compose the emotional beat

Load the Brand Emotion module if this brand has one filled in, and select the
task-relevant beat from its current emotional operating arc. If no Brand
Emotion module is filled in, use `Brand Brain → pillars` instead. For a
single still, show one dominant beat and imply the adjacent beat. For a
sequence or a film, move forward through the arc without resetting it. Let
product use cause the feeling.

When the user asks for more excitement, increase:

- forward body engagement;
- expressive but believable eyes and mouth;
- social interaction and chemistry;
- camera proximity or controlled perspective energy;
- prop use and lived-in detail;
- contrast between anticipation and release.

Do not increase energy through neon, nightclub coding, alcohol cues (unless
the brand is an alcohol brand and explicitly wants them), cartoon effects,
violent reactions, or identity distortion.

## 10. Prompt architecture for still images

This is the architecture for every still, targeting `Brand Brain →
engines.still_engine`. Write sections in this order, omitting only irrelevant
ones:

1. **Runtime tags** — only those actually present: characters, the exact
   product, and one Pattern tag if Pattern appears.
2. **Command** — CREATE, EDIT, or CORRECT in one sentence.
3. **Format** — one image, aspect ratio, medium, no collage/text if relevant.
4. **Reference roles** — what each reference controls and excludes.
5. **Continuity/scene lock** — preserved facts and positions.
6. **Character wardrobe** — tag plus clothing only, one block per person; never facial or physical description.
7. **Action and anatomy** — hand/object/gaze mechanics.
8. **Environment and props** — credible lived-in context.
9. **Product** — tag plus state, handling, and placement; no form or absolute
   size language. In stills, include the delegation block and the
   relative-smallness list from `product-scale.md`.
10. **Pattern binding**, when Pattern appears — the chosen Pattern tag bound to
    the exact named bounded Object, plus physical integration and the
    no-pattern-elsewhere statement.
11. **Camera and composition** — camera location, lens feeling, crop, depth.
12. **Lighting and colour** — motivated light, plus the named palette with its
    hex values and its ratio, carried by named objects rather than by a grade
    alone.
13. **Mood and brand emotion** — visible emotional beat.
14. **Style** — production medium and realism.
15. **Strict exclusions** — task-specific failure modes.

Do not bloat a simple correction prompt with unrelated campaign strategy. For
fragile edits, repetition is useful: state the modification scope once near the
top, list the absolute lock, and repeat the most likely failures in exclusions.

## 11. Edit and correction locks

For EDIT or CORRECT, use this hierarchy:

1. Name the only allowed change.
2. Name the exact reference or tag controlling the replacement.
3. Define seamless integration: perspective, material, scale, contact,
   lighting, shadows, skin, neck blend, reflections, or depth as applicable.
4. List everything that must remain unchanged.
5. Say not to regenerate or recompose the full image.
6. Reject changes to crop, camera, lighting, color grade, poses, hands,
   wardrobe, product, Pattern, props, furniture, and background unless they are
   part of the requested correction.

For face repair, allow changes only to head, hair, facial identity, and the
minimum neck blend required. Preserve body, pose, hands, clothing, props,
product, Pattern, environment, crop, focus, lighting, and color.

For light repair, transfer only direction, shadow rhythm, color temperature,
and exposure behavior from the lighting reference. Preserve faces, identity,
positions, wardrobe, materials, product, framing, and geometry.

## 12A. Direct the film before prompting it

An undirected video prompt is the single largest cause of failed generations.
For any ANIMATE or film request, deliver the creative direction first and wait
for the user's approval before writing the final prompt. Skip this step only
when the user explicitly asks for the prompt alone.

The direction pass contains:

1. **Deliverable decision** — cinematic film or teaser; dynamic or static
   camera; duration; aspect ratio; single continuous take or a shot sequence.
   Name the risk when a story is dense enough that one take may not hold it.
2. **Act structure** — the beats in order, each with a purpose. Every beat the
   user wrote must survive; do not silently drop story to save seconds.
3. **Timecoded breakdown** — second ranges with action, camera, and emotional
   beat for each.
4. **Readability check** — state plainly whether a first-time viewer with no
   context understands the story. If not, say which beat fails and propose the
   fix.
5. **Dialogue** — rewrite lines that are unclear or flat, and say which lines
   changed and why.
6. **Product moment** — where the product enters, how it is held, and which
   emotional beat it causes.
7. **Landing frame** — the final composition and whether a packshot follows.

Duration guidance: a single clip runs to `Brand Brain →
engines.video_clip_ceiling_seconds` maximum, and a film is always delivered as
one prompt (section 13). When a scenario needs more time than that, compress
it honestly or tell the user it does not fit and ask how they want to proceed.
Do not fall back to splitting it into separate labelled prompts.

## 12A2. Undirected film: UGC and creator footage

When section 2B lands on undirected, the goal is footage that reads as a real
person's own. Skip the direction pass in 12A entirely — there is no timecoded
breakdown to approve, because the thing being made is not composed. Go straight
to the prompt.

Almost every cinematic default is deliberately dropped:

- **Camera** — a phone held in the hand, or propped on a table. Slight sway,
  small corrections, the occasional drift out of frame. Selfie framing or
  arm's-length framing. No dolly, no crane, no gimbal glide, no rack focus.
- **Framing** — imperfect on purpose. Subject slightly off-centre, headroom too
  tight or too loose, a thumb near the lens edge, the product entering frame
  unevenly.
- **Light** — whatever the room actually has: a window, a ceiling light, phone
  screen glow, harsh midday sun. Mixed colour temperatures are correct here.
  Any product/retail lighting ratio in `scene-defaults.md` does not apply.
- **Place** — ordinary and lived-in. A real kitchen, a car, a desk with clutter,
  a gym floor, a bedroom. This brand's approved archive locations are a
  directed-film default and are set aside here.
- **Grade** — none. Phone-native colour, mild compression, no cinematic curve.
- **Performance** — direct address to camera is normal. Unpolished speech, a
  pause, a small laugh, a restart. Nothing choreographed.
- **Sound** — the phone's own microphone: room tone, slight echo, distant
  traffic, handling noise. Still write the signature diegetic sounds from
  `Brand Brain → sound_defaults`, because they carry product truth here
  as much as anywhere. No scored music by default: a track is what makes
  creator footage read as an advert. If the user wants one for a social
  cutdown, say in one line what it costs, then write it to section 12D.2.
- **Take** — one continuous take is the natural form. If the story needs a cut,
  make it an abrupt phone-style jump cut inside the single prompt, not a
  composed transition.

What does not change:

- one prompt for the whole clip (section 13);
- every tag rule in section 5, including exact spelling and naming no unused
  tag;
- no description of a tagged subject, and the product still at truthful scale —
  a phone-shot product is if anything easier to get wrong, so the anchors in
  `product-scale.md` still apply;
- Pattern never on the product;
- wardrobe written when the situation calls for it (section 5.3a), here in
  everyday clothes rather than styled ones.

Pattern and brand palette are weak defaults in this register. A real person's
kitchen does not carry brand colour, and forcing either is exactly what makes a
UGC clip read as an advert. Include them only where they would plausibly be
there.

Undirected does not mean careless. The label stays readable, the product stays
correct, the clip still has a reason to exist. The looseness is a chosen style,
executed precisely.

## 12B. Prompt architecture for video

This is the architecture for every film, targeting `Brand Brain →
engines.video_engine`. For text-to-video or image-to-video, specify:

- the engine, named explicitly (`engines.video_engine`);
- duration and aspect ratio;
- start-frame truth and any end-frame requirement;
- shot-by-shot or second-by-second beat progression;
- camera movement with speed and direction;
- character action and eye line;
- product position, closure state, grip, and placement in frame — never its
  size, proportions, or form;
- Pattern, when present, carried by a named bounded object and behaving as a
  physical surface across the whole clip — never a floating effect, never
  spreading beyond that object;
- brand palette with hex values and its ratio, carried by named objects and by
  motivated light, holding steady for the whole clip with no drift into
  another colour world;
- **sound** — the video engine generates audio, so write it. See section 12D;
- fabric, hair, liquid/material, and environmental motion;
- continuity locks and anti-morphing constraints;
- final frame composition and emotional landing.

Prefer one continuous cinematic action per clip, clear timing, restrained
camera motion, and explicit identity/product preservation. Avoid unrelated
cuts inside a short clip unless the user asks for a montage.

When the scenario carries full story detail, preserve all of it. Do not trim
beats to make the timing comfortable; tighten the camera and the performance
instead.

## 12C. Standing production rules

Apply every rule in `Brand Brain → standing_production_rules` to every
still and film unless the user overrides it for a specific piece. These are
usually small physical-truth facts about how this brand's product is actually
handled that a generator would otherwise guess wrong (for example, how a
closure opens, or whether prop text is handwritten or printed).

## 12D. Sound

The video engine generates audio, so sound belongs in the prompt rather than in
a note for the edit. An unwritten soundtrack is not silence — it is whatever
the model guesses, usually generic music carrying none of the brand.

Sound is where the brand's own sensory truth lives — use
`Brand Brain → sound_defaults.signature_diegetic_sounds` as the two or
three sounds that carry it almost by themselves. A frame can show a quality;
only sound lets the viewer feel it.

Around those signature sounds, write the room: ambient air, distant
conversation, water, a breeze, footfall. Keep it real.

Write sound as a short block naming each sound and where it lands, in the same
timecode language as the beats. Match it to what is on screen — a sound with no
matching action reads as an error — and let it follow the situation from
section 2A.

Sound is a default, not a lock. A user who wants a silent clip, music only, or
a voiceover gets it: name the departure in one line and write what they asked
for.

### 12D.1 Decide whether the piece wants music

Some films need a track and some are ruined by one. Work out which before
writing the sound block, the same way section 2B works out the register, using
`Brand Brain → sound_defaults.directed_register_gets_music` /
`undirected_register_gets_music` as the defaults.

**Write music** for teasers, campaign films, launch films, hero films, brand
films, social ads, Reels and TikTok cutdowns, product montages, event and
sponsorship pieces, and anything built to be scrolled past and stopped. On
these platforms a silent clip reads as broken audio rather than as a choice,
and the track is what carries pace and mood.

**Leave music out** of testimonial, review, unboxing, vlog, street-reaction and
other undirected footage, and of any piece whose whole claim is that it is
real. A score on a UGC clip is the single fastest way to make it read as an
advert, which is the one thing that register exists to avoid.

When the request does not settle it, follow the register. A user who wants
music on a UGC clip gets it — social cutdowns of creator footage often carry
one — but say in one line that it costs the clip some of its realism, then
write it.

### 12D.2 Write music to the mood, not by name

Never name a real song, artist, band or commercial track. It is a rights problem
and the model cannot resolve it anyway — it returns a vague imitation. Describe
the music instead, so the model can generate it:

- **genre and instrumentation** — nylon-string guitar and hand percussion, warm
  analogue synth and soft bass, acoustic piano, muted horns, a light electronic
  pulse;
- **tempo and energy** — a rough BPM range and whether it sits under the picture
  or drives it;
- **texture** — sparse or layered, dry or reverberant, organic or electronic;
- **arc across the clip** — where it enters, where it lifts, where it drops away.
  A track that simply plays for the full duration wastes the strongest tool for
  pacing a short film;
- **mood in plain words** — sunlit and unhurried, buoyant, playful, hypnotic,
  celebratory, cool and restrained.

Match all of it to the situation from section 2A and to the emotional beat from
section 9. Reach for the mood the picture already has rather than importing a
different one.

**Music never buries the diegetic sound.** The brand's signature sounds must
stay audible and forward with the track sitting behind them. Where a beat
lands on a signature sound, say so — dropping the music out for half a second
so it lands clean is worth more than any amount of production on the track
itself.

Write music as its own lines inside the SOUND block, with entry and exit
timecodes like every other sound. No lyrics and no vocal hooks by default:
generative vocals arrive garbled, and words compete with the picture in a piece
with no dialogue.

## 13. One prompt for the whole film

**A film is always delivered as a single prompt.** However many shots,
locations, characters or beats the story contains, it arrives in one
copy-ready block. Never split a film into `SHOT 01`, `SHOT 02`, never hand back
a numbered set of prompts, and never ask the user to run them one after
another.

Shots do not disappear — they live inside the one prompt as timed beats on a
single timeline, each with its own framing, camera move, action and sound,
written in sequence. Section 12B is the architecture for that block, and the
continuity ledger below is what keeps the beats consistent inside it.

This holds for stills too, in its own way: one requested image is one prompt.
The difference is that a set of genuinely separate stills is a set of separate
images, so each gets its own prompt — while a film, however many shots it
contains, is one continuous piece and gets one.

There is a real constraint behind this: `Brand Brain →
engines.video_clip_ceiling_seconds`. If the story genuinely cannot fit, say so
plainly and either tighten it to fit or ask the user how they want to
proceed — do not silently fall back to splitting it into separate prompts.

### 13.1 Continuity ledger

Across the beats of that single prompt, silently track:

- character position and identity;
- wardrobe and accessories;
- purchased/carried objects;
- product identity, count, closure state, and condition state;
- Pattern object and placement;
- time of day and location progression;
- emotional beat;
- camera grammar;
- aspect ratio and medium.

Carry only story-relevant objects forward. Do not reset clothing or duplicate
products between shots.

## 14. Task-specific exclusions

Do not paste one universal negative list into every prompt. Select likely
failures from these groups, adapted with `Brand Brain → scene_defaults.reject_list`:

- **Identity:** approximate lookalike, blended identity, swapped face, changed
  age, altered hair, beauty retouching, direct camera gaze when unrequested.
  Phrase these as outcomes to avoid, never as descriptions of how the subject
  should instead look.
- **Anatomy:** extra fingers, fused hands, floating prop, impossible grip,
  merged objects, oversized reaching hand.
- **Product:** wrong SKU/variant, rescaled or reproportioned product, wrong
  closure, closure state error, invented label, mirrored type, fake logo,
  duplicate product, blocked product.
- **Pattern:** wallpaper, full-frame pattern, floating shapes, graphic overlay,
  pattern on clothing or face when unrequested, and pattern on the product —
  which is never permitted.
- **Scene:** changed room, moved object, removed prop, new character, changed
  wardrobe, reframing, collage, split screen, random text, printed or typeset
  prop text.
- **Colour:** entries from `Brand Brain → color_palette.palette_rejects`,
  colour-graded product surfaces, palette drift across a clip.
- **Brand:** categories or associations this brand explicitly does not want to
  be coded as (list them per project), CGI or illustration when photography is
  requested.
- **Video:** identity drift, label morphing, product stretching, object
  popping, hand teleportation, frame warping, uncontrolled camera shake,
  unrequested cuts, motion blur hiding the product, on-screen captions or
  titles.

Never name an unused runtime tag inside an exclusion list. Describe the
unwanted result instead.

An exclusion is not a loophole for description. Writing "not short, not wide"
next to a tagged product plants size language just as effectively as stating a
measurement. Keep exclusions to failure modes, never to corrective form
detail.

The line between the two: naming a wrong **format** is a failure mode and is
allowed — "no oversized product", "not reading as [wrong size]" — sourced from
this brand's canonical negative constraints where they exist. Writing a
corrective **dimension** beside the tag is description and is not allowed. See
`product-scale.md` section 5.

## 15. Delivery format

Return:

1. one short setup note, in the user's language, only when a reference role,
   assumption, or tag instruction materially helps the user;
2. for video, the creative direction first and the prompt only after approval;
3. one complete English prompt in a single copy-ready block — **one prompt for
   the whole film**, never a set of per-shot prompts.

Do not fragment one requested prompt into "main prompt" and "negative prompt"
unless the target engine requires separate fields. Do not return analysis,
brand theory, or a checklist when the user asked only for the finished prompt.

Before delivery, run `quality-control.md` and revise all failed applicable
checks.
