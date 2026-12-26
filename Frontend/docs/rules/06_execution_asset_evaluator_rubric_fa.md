# Section 06 - Evaluator 6 Rubric

Version: `execution-asset-rubric-v1`

Authority: Product Owner approved

Evaluator 6 must evaluate every criterion exactly once. It must not return a
numeric score, replacement copy, a replacement image or generation
instructions.

## Stable criterion IDs

### STRATEGIC_ALIGNMENT

Consistency with approved Campaign objective, strategic direction, Brand role
and desired response.

### MEDIA_FIT

Fitness for the approved touchpoint role, context, format and Media Plan
constraints.

### CREATIVE_FOUNDATION_ALIGNMENT

Consistency with the approved Big Idea, Campaign Theme, Brand Narrative,
Storytelling, Messaging Hierarchy and Creative Territories where applicable.

### ART_DIRECTION_ALIGNMENT

Consistency of form, palette, lighting, material/texture, composition,
typography, pattern, visual language and mood.

### KEY_VISUAL_CONTINUITY

Preservation of selected Key Visual identity and visual anchors when continuity
is required. If continuity is not applicable, do not manufacture a failure.

### SEMANTIC_FITNESS

Whether the Asset communicates the exact purpose and intended message in its
Asset Brief.

### MESSAGE_ACCURACY

Whether visible or implicit copy, claims, hierarchy and Brand/product messaging
remain supported and free of contradiction.

### COMPOSITION_LEGIBILITY

Hierarchy, focal point, framing, safe areas, logo/text readability and essential
content visibility.

### PRODUCTION_FEASIBILITY

Practical usability for the declared touchpoint/format without evident
production incompatibility.

### RIGHTS_PROVENANCE

Sufficient source, ownership, parent lineage and usage-rights evidence.

## Structured result

```json
{
  "status": "ALIGNED | NEEDS_ATTENTION | INSUFFICIENT_EVIDENCE",
  "findings": [
    {
      "criterionId": "one approved criterion ID",
      "status": "ALIGNED | NEEDS_ATTENTION | INSUFFICIENT_EVIDENCE",
      "evidenceRefs": ["validated-source-id"],
      "impact": "string",
      "explanation": "string"
    }
  ]
}
```
