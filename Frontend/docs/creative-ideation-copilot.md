# Creative Ideation Copilot

## Scope

This feature lives only in Campaign Brain. It reads the five upstream Campaign
documents but does not change their screens, approval workflow, or schema.

## Campaign Knowledge

Each Campaign has one `campaign_knowledge_sets.id`, linked to both
`campaign_pilots.id` and its Client Brand. Its OpenAI vector store is the latest
ready Campaign Brain vector store. Brand Knowledge in the Admin panel is not
used by this feature.

The normal unlock gate requires current approved versions of:

1. Client Brief
2. Research Report
3. Strategic Diagnosis Report
4. Campaign Strategy
5. Media Plan

For local Agent testing only,
`CREATIVE_IDEATION_TEST_BYPASS_APPROVALS=true` bypasses the document gate. The
flag is ignored in production and does not bypass Platform Owner authorization.

After final approval, Creative Brief becomes the sixth Campaign Knowledge
source and its PDF is attached to the Campaign vector store through the OpenAI
API.

## OpenAI Platform configuration

Use two reusable prompt IDs:

- `OPENAI_CREATIVE_BRAINSTORMER_PROMPT_ID`
- `OPENAI_CREATIVE_EVALUATOR_PROMPT_ID`

Use these normalized knowledge filenames in OpenAI Platform:

- `Creative_Strategy_Global_Brainstormer_Do_Dont_FA_v03.docx`
- `Creative_Strategy_Global_Evaluator_Rubric_FA_v03.docx`

The Brainstormer rules vector store contains only the Do/Don't file. The
Evaluator rules vector store contains only the Evaluator Rubric file. Their
IDs are configured with:

- `OPENAI_CREATIVE_BRAINSTORM_RULES_VECTOR_STORE_ID`
- `OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID`

At runtime, OpenAI File Search receives the current Campaign vector store plus
the appropriate global rule stores. The Brainstormer receives Campaign
Knowledge plus Do/Don't. The Evaluator receives Campaign Knowledge plus
Do/Don't plus Evaluator Rubric. Missing optional global store IDs do not block a
Campaign request; the Agent continues with its isolated Campaign Knowledge.
Strict Structured Outputs keep suggestion text separate from evaluator
explanations, violated criteria, evidence source, and replacement-ready text.

## Creative Brief output

The PDF contains only:

- H1: Creative Brief
- H2: each included section
- body text and approved Key Visual references/captions

Sections are Big Idea, Creative Platform, Campaign Theme, Brand Narrative,
Storytelling, Messaging Hierarchy, Creative Territories, Key Visual Direction,
and Tone Adaptation only when required.

Only a Platform Owner can approve. Approval requires all included fields, a
full alignment review, and resolution of outstanding suggestions. Approval
creates the PDF atomically in the database; OpenAI indexing is tracked
separately so a provider retry cannot corrupt the approved brief.
