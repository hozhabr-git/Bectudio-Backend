---
okf_schema: '1.0'
document_type: PRODUCTION_PLAYBOOK
module_id: scene-defaults
brand: "this brand"
brand_slug: "brand"
version: 1.0.0
status: TEMPLATE
authority: USER_APPROVED
scope: default look, mood, lighting, styling and pillar expression for this brand's frames; every default here is overridable
language: en
---

# this brand Scene Defaults

> This file's mechanics are generic; its concrete content should come almost
> entirely from `Brand Brain → scene_defaults` and `→ pillars`. Fill
> those fields; you should rarely need to edit prose here.

Everything in this file is a **default**, not a rule. It is where a frame
starts when the user has not said otherwise. Any of it can be set aside: name
the departure in one line, as the override protocol in `SKILL.md` requires,
then build what was asked for.

Two things in this file are not defaults, and they are marked where they
appear: the four locked rules, and the ban on Pattern touching the product.
Nothing here loosens either.

Read this after `prompt-director.md` section 2A. The situation comes first;
these defaults are what the situation adjusts.

## 1. Two visual regimes

Most brands' frames fall into two families, and they look different on
purpose. Decide which one the request belongs to before anything else.

**Lifestyle** — a person, a place, a moment. This is the default regime and the
one most requests land in. It follows `Brand Brain → scene_defaults.lifestyle`.

**Studio product** — the product alone or nearly alone, arranged and lit as an
object. `Brand Brain → scene_defaults.studio_product` governs it. It
typically permits more saturation and staging than the lifestyle regime does —
see `color_palette.studio_regime_saturation_allowance`.

A request can contain both: a lifestyle film with one studio packshot beat is
normal. Switch regimes at the shot, not across the whole piece.

## 2. Lifestyle default

Read `Brand Brain → scene_defaults.lifestyle` for this brand's approved
grammar: place, architecture, light signature, wardrobe, and props. Write
whatever it specifies as concretely as it is specified — a config with three
named light carriers should produce a prompt with those three named light
carriers, not a paraphrase of "natural daylight".

If `light_signature` lists several named carriers (a hard-edged shadow, a
backlight rim, a bounce off a surface, a caustic reflection, and similar),
treat "natural daylight" alone as insufficient — it comes back flat and
neutral and the frame stops looking like this brand. Write at least three of
the configured carriers in any lifestyle frame whenever the config supplies
that many, one of them ideally a shadow or a light-patch carrier, so the light
has something physical to prove itself on. Absent that, the generator settles
for ambient neutral fill.

No studio lighting and no seamless backdrop in this regime, unless the
brand's config specifically calls for a lit-interior look.

**Palette.** Close to the ratio in `color_palette.ratio_description` without
being forced.

**The product.** In hand or standing on the surface, label toward camera, in
the foreground but not filling the frame, at natural size against the hand and
the surrounding objects.

**Pattern.** If this brand has Pattern tags, the archive frames may carry none
of them — Pattern remains a strong default in this regime, but its absence in
a lifestyle frame is normal and is not a defect.

## 3. The brand's pillars, made visible

Read `Brand Brain → pillars`. These are what the work has to show. They
do not all need to appear in every shot — spread them across a piece rather
than loading each frame with all of them.

For each pillar, use its `how_made_visible` text as the concrete direction for
what to put in frame. If a pillar concerns a visible material fact about the
product (colour, texture, condition), write that fact as scene truth — a fact
about the environment or the object's observable state — never as a
description of the tagged object's own form.

Do not build before-and-after transformation scenes for a pillar unless the
brand's own config or the user asks for that; a settled pillar treatment is
not to be extended without instruction.

## 4. Studio product default

For frames where the product stands alone or nearly alone, follow
`Brand Brain → scene_defaults.studio_product.style`.

If `color_palette.studio_regime_saturation_allowance` is true, this regime
permits higher saturation and stronger colour fields than the normal ratio,
because the frame is a designed object rather than a room. It is a sanctioned
departure from the colour default and needs no separate announcement. What it
does not permit: colour laid on the product itself, or a treatment listed in
`color_palette.palette_rejects`.

Everything else still holds. The product is never enlarged past truthful scale
— a bare studio ground removes the very anchors that hold scale, so read
`product-scale.md` section 8 and put a hand, a glass, or a small prop in
frame.

## 5. Lighting default

For lifestyle frames, light follows section 2 above.

For product, retail, and studio frames, use
`Brand Brain → scene_defaults.lighting_ratio_product_frames` if
configured — a working ratio of named light shares, each with a stated job
(readability, condition proof, warmth, atmosphere, and similar). If this list
is empty, use plain, motivated daylight or interior light appropriate to the
scene and state it explicitly rather than leaving it generic.

With a configured ratio:

- the label/readable surface stays legible — that is what the dominant clean
  light share is for;
- atmospheric or accent light stays off the product itself and lives on walls,
  floors and secondary surfaces;
- atmospheric light never overpowers the light on the product;
- backlight through a translucent material, if the product has one, can make
  it glow without distorting the label.

Avoid, by default: neon and theatrical colour, and whatever category
associations this brand does not want to be coded as (record them in
`color_palette.palette_rejects` and `scene_defaults.reject_list.category`).

## 6. Surface and material behaviour

Six standards, each a boundary rather than a style — adapt the specific
materials to this brand via `scene_defaults`, but the shape holds for any
brand:

- **Textured honestly, not messy.** Condensation, wear, or use-marks that are
  true to the product read as authentic. Puddles, drips, or damage that go
  beyond that read like an accident.
- **Glossy, not fake.** Real material reflection. Not CGI oversaturation or
  plastic sheen.
- **Premium, not distant.** Quality materials appropriate to the brand's
  actual price point and positioning, not materials so heavy or exclusive that
  the product feels out of reach.
- **Tactile, not cosmetic.** Textures that code the product's actual category
  — do not borrow the visual language of an unrelated category (e.g. writing
  a food product with skincare/perfume textures).
- **Clean, not clinical.** Order reads as quality; sterile or medical-coded
  whiteness reads wrong for most consumer brands.
- **Reflective, not noisy.** Reflection should serve the product, not scatter
  attention.

Behind a product row, keep the surface light and quiet so the label reads.

## 7. Composition sentences

Use `Brand Brain → scene_defaults.composition_starters` if filled in —
these are named "this already works" shot recipes specific to the brand. If
empty, compose from the lifestyle/studio defaults directly rather than
inventing an unrelated composition style.

## 8. Default rejects

Carry these into the prompt's exclusion block, adapted to the frame, from
`Brand Brain → scene_defaults.reject_list`:

- **Scale** — wrong-format appearances specific to this product (oversized,
  or reading as a different real-world product/format).
- **Category** — associations this brand does not want to be coded as.
- **Light and colour** — from `color_palette.palette_rejects`.
- **Pattern** — wallpaper, full-frame overlay, floating shapes, graphic
  overlay, pattern on clothing or faces when unrequested, a product shown
  beside another product's Pattern, and **[LOCKED]** pattern on any surface of
  the product.
- **Text** — on-screen text, captions, subtitles, title cards, lower thirds,
  taglines, watermarks, rendered logos, invented signage or packaging copy —
  no type anywhere in frame.
- **Physics** — floating or unsupported product, a product held by a hand
  that is not visible, a two-handed action performed with one free hand, a
  hand that appears or vanishes between beats.

Write rejects as descriptions, never as tags. With several product and Pattern
tags potentially in the roster, naming a tag in order to exclude it is the
fastest way to summon it — say "no oversized product", never name the tag.

## 9. Cross-check before delivery

For any frame, confirm each layer is actually doing its job rather than
sitting empty: does the space hold the product at reachable scale; does colour
let the label/key surface read; does form come from the product or the act of
using it; do materials prove the pillar's condition claim (fresh, cold, new,
premium, and similar); does light make the product both readable and
desirable? A layer with nothing to say in a frame is usually a layer that was
forgotten.
