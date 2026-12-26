---
okf_schema: '1.0'
document_type: PRODUCTION_PLAYBOOK
module_id: product-scale
brand: "this brand"
brand_slug: "brand"
version: 1.0.0
status: TEMPLATE
authority: USER_APPROVED
scope: how to hold the tagged product at the correct size in a generated frame; operational only, subordinate to canonical dimension truth
language: en
---

# this brand Product Scale

> This file is entirely mechanics — it should not need brand-specific
> editing. It references `Brand Brain → tags.products` for which tag is
> in play, and any brand-specific dimension/hand-scale reference modules this
> brand has under `references/` for exact size truth.

Read this whenever the product appears in a still image, and at the direction
stage for any film shot where the product is held or placed in the foreground.

This file is operational. It does not carry dimension truth and does not
restate it. If this brand has canonical dimension or hand-scale reference
modules under `references/`, load them for what the product actually is. This
file governs only how scale is written into a prompt.

## 0. Scope of the exception — product only

The locked rule in `SKILL.md` stands: a tagged subject is never described.
This file opens one narrow, deliberate exception inside it, and the exception
covers the tagged **product** and nothing else.

Permitted for the tagged product:

- **relative scale** — stating that the product is small relative to named
  objects that are genuinely in the frame;
- **delegation** — pointing the generator at the tag as the source of truth for
  scale, silhouette, finish, closure and label;
- **named wrong formats** in an exclusion list, drawn from this brand's
  canonical negative constraints where they exist.

Still forbidden for the tagged product, without exception:

- any measurement, dimension, height, width, diameter, or volume figure;
- any adjective describing the product's own form — compact, short, rounded,
  short-necked, palm-sized, chubby, slim. These read as form description
  regardless of intent, and the delegation construction in section 3 makes them
  unnecessary;
- label artwork, typography, logo rendering, material colour, closure
  geometry.

**This exception does not extend to any other tag.** A tagged character is
never anchored, compared, or described by size, build or height. Pattern is
never described by motif, colour or geometry. Those rules remain absolute.

## 1. Why the failure happens

A model cannot render a measurement. It renders relationships — this object
against that hand, that table, that controller. Size is not a property the
model stores about an object; it is inferred from whatever else is in the
frame.

When nothing of known size is in frame, nothing constrains the product and the
model answers with its prior — usually whatever category of object dominates
its training data for that kind of photography. A niche or newly trained
product tag sits in the tail of that distribution, so it needs help.

Video mostly escapes this by accident, not design: a character is in nearly
every shot so a hand or body is almost always in frame; motion forces the model
to solve physics and physics fixes size; temporal consistency means the first
frame's scale binds the rest. A still has none of those three.

## 2. The relative-smallness list

This is the highest-value block in the whole prompt. Do not write "include an
anchor object" — enumerate the comparison objects and state the direction, so
the generator is never left to choose what to measure against.

The shape:

> The product must remain naturally small relative to:
> [three to five objects genuinely in this frame].

Three to five objects. Every one of them genuinely in that frame. Every one of
them something with a strong, well-learned real-world size — hands, a game
controller, a smartphone, a standard mug, a drinking glass, a dinner plate, a
laptop, a paperback, a piece of fruit, an ice cube, a napkin, a remote
control, a set of keys.

This is a statement about the relationship between objects, not about the
product's form, which is why it sits inside the exception. Note the direction
is always stated: *small relative to*, never a bare list of nearby objects.

## 3. Delegate to the tag rather than describing

This construction is markedly stronger than any description, because
grammatically it points the generator at the trained reference instead of
competing with it:

> Use the exact tagged product as the absolute source of truth for: real-world
> scale, silhouette and proportions, material and finish, closure, exact label
> artwork, typography, colours and logo, packaging proportions.

Every property named must be one the reference genuinely carries. The list
tells the generator where to look; it never adds information. Written this way,
the properties that the locked rule forbids you to describe are still governed
— by the tag, which is where they belong.

## 3a. Narrative focus is not scale

Keeping the product out of the hero *position* is a rule about size, not about
attention. A film may be entirely about the product — every beat built around
it, the product on screen throughout — and still hold it at truthful scale in
every frame. Focus decides what the story is about; scale decides how large the
object renders. They are separate controls.

Never read "the product is the focus" as permission to enlarge it, and never
reduce the product's role in the story to fix a scale problem. Fix scale with
the anchors in sections 2 and 4.

The user sets the focus. By default the product carries the piece and stays
present across it; a user who wants it in one closing shot, glimpsed once, or
absent from the video entirely gets exactly that — name in one line what moves,
then build it.

## 4. Keep the product out of the hero position

A product occupying a small fraction of the frame has far less licence to
inflate than one filling it. Say it plainly in the prompt — *do not enlarge it
into a foreground hero object* — and support it with three directing
decisions:

- a wide-normal lens at a human vantage point, 28–35 mm at seated eye or chest
  height; never a macro, a long lens, or a low angle looking up;
- a scene dense with objects of known size, a lifestyle setting rather than a
  bare surface. This is the most reliable lever available and it is a directing
  choice, not a prompt trick;
- depth layers named — the surface and product in the lower foreground, the
  people in the central middle ground — so the generator has a spatial
  structure to place sizes into.

## 5. Name the wrong formats

A named forbidden list outperforms a general prohibition. Draw the formats
from this brand's canonical negative constraints where they exist, rather than
inventing them — the substitutions a given product actually suffers (an
oversized product, a stretched or wrong-proportioned container, or the
product reading as a different, wrong real-world size class entirely).

The anti-loophole rule in `prompt-director.md` section 14 still holds and does
not conflict with this. The line is: naming a wrong **format** is a failure
mode and is allowed; writing a corrective **dimension** beside the tag is
description and is not. "No [specific wrong silhouette]" is permitted. "Not
tall, not narrow, roughly [size]" is not.

## 6. The template

Assemble in this order:

```
PRODUCT:
Place exactly one [state — e.g. cold / sealed / upright] <product tag> on
[surface], positioned [where in frame — and not as the hero].

Use the exact tagged product as the absolute source of truth for:
real-world scale, silhouette and proportions, material and finish, closure,
exact label artwork, typography, colours and logo, packaging proportions.

The product must remain naturally small relative to:
[three to five objects genuinely in this frame].

Do not enlarge it into a foreground hero object.
[Label orientation. Nothing covering it. Closure state.]

COMPOSITION:
[Depth layers named.] [28–35 mm, human vantage height.]

EXCLUSIONS:
[Named wrong formats from this brand's canonical negative constraints.]
```

## 7. Two tempting mistakes

**Do not state a camera distance in centimetres.** "Photographed from roughly
40 cm away" is a product-photography distance: it describes precisely the tight
framing where inflation happens, and pulls the shot toward the hard case rather
than away from it. State focal length and vantage point instead.

**Do not announce scale as the most important thing in the image.** A heading
like "PRODUCT SCALE — the single most important constraint" makes the product
the subject of the prompt, and a product that is the subject of the prompt
tends to become the subject of the frame. Keep the scale block inside the
product section, in a normal voice, and let composition do the work.

## 8. The hard case: packshots

Everything above works because the product sits in a scene full of other
objects. A clean packshot on a plain ground has no comparison objects at all,
and no wording fully substitutes for one. In order of effectiveness:

1. **Put a hand in it.** A hand holding or resting beside the product turns the
   hardest case into the easiest one, and it is nearly always creatively
   acceptable. Grip behaviour is governed by this brand's canonical hand-scale
   guide, if one exists.
2. **Add one small permitted prop** — an object whose size is also pinned and
   plausible in context. One object is enough.
3. **If it must be bare** — fine tight surface texture detail, a visible
   surface edge, a cast shadow, and the named wrong formats. Expect retries,
   and say so rather than promising a clean result.

When a user is repeatedly losing packshots to this, the honest advice is to
change the shot, not the prompt.

## 9. In film prompts

Most of this arrives free. Two things still need writing:

- the hand relationship at the moment the product is first held;
- the named wrong formats, once, in the continuity ledger.

Do not paste the full still template into a video prompt. It is budget spent
on a problem the film does not have.

## 10. The durable fix

A trained reference does not carry size. It carries shape, proportion, closure
and label, but if the reference was itself a packshot on a plain ground there
was no scale information in the image to learn from. The tag keeps the product
looking like that product at any size at all.

If the user is losing repeated generations to this, the lasting fix is to train
a second reference of the same product held in a hand. Raise it once, then stop
— it is their call, not a blocker.
