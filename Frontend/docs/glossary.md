# Bextudio Display Glossary

The canonical interface naming rules remain in
`knowledge-base/Interface Glossary.md`. This file records display mappings for
stored values that must never be shown directly to users.

## Out-of-date dependencies

Creative Strategy names the affected Section when a Section readiness record
is out of date. Campaign Brain and rule changes are named as global Strategy
dependencies instead. Unknown reasons use the generic out-of-date message and
are logged for follow-up.

Visual Development uses these mappings:

| Stored value | Display |
| --- | --- |
| `FOUNDATION_SNAPSHOT_STALE` | The Approved Strategy changed |
| `ART_DIRECTION_STALE` | Visual Language changed |
| `ART_DIRECTION_CHANGED` | Visual Language changed |
| `SELECTED_KEY_VISUAL_STALE` | A selected Key Visual changed |
| `SELECTED_KEY_VISUAL_SET_CHANGED` | The selected Key Visuals changed |

Append the out-of-date date when it is available, for example:
`Visual Language changed on Aug 14`.

Never display an unmapped database code or sentence. Keep the existing generic
copy and log the stored value instead.

## Visual Development stage status

Stage status describes whether work can proceed in a Visual Development stage.
It is distinct from the currentness of an artifact, which uses `Out of date` for
the current stale artifact and `Reference only` for preserved earlier versions.

| Stored stage state  | Display           | Meaning                                                                         |
| ------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `AVAILABLE`         | Ready to start    | Prerequisites are current and the stage has no current work yet.                |
| `IN_PROGRESS`       | In progress       | Current stage work exists and is unfinished.                                    |
| `AWAITING_APPROVAL` | Awaiting approval | Current work has been evaluated and awaits a human decision.                    |
| `READY`             | Ready             | Current stage output is ready for downstream work.                              |
| `LOCKED`            | Locked            | A prerequisite has not yet been completed.                                      |
| `STALE`             | Needs update      | A prerequisite changed and current upstream work is required before continuing. |

## Earlier suggestions

Campaign Brain suggestions generated before the current Suggested direction.
They remain available whether or not the user has saved them as Directions.

## Working-area primary action

At most one action in a working area is primary: whichever action moves the
user to the next step.

## Creative evaluation rubric labels

Creative Brief evaluation criteria use human-readable labels in the interface.
Stored snake_case rubric keys must never render directly.

| Stored key | Display label |
| --- | --- |
| `brand_fit` | Brand fit |
| `conceptual_distinction` | Conceptual distinction |
| `creative_platform_integrity` | Creative platform integrity |
| `message_discipline` | Message discipline |
| `single_minded_coherence` | Single-minded coherence |

An unknown key falls back to title case with underscores replaced by spaces.
