# Campaign Proposal Builder — Backend & Agent Specification

> وضعیت: **Feasibility approved / implementation pending**
>
> مخاطب: توسعه‌دهندهٔ backend که این specification را اجرا می‌کند.
>
> محدوده: فقط backend، مدل داده، RAG، Agentها، امنیت، lifecycle و تست. **هیچ تصمیم، تغییر یا پیشنهادی دربارهٔ UI/UX در این سند نیست.**

## 0. قفل شروع کار

قبل از هر تغییر، وضعیت همان‌روز repository باید read-only بررسی شود: branch/commit، تغییرات هم‌زمان، migrationهای جدید، Campaign Brain، Creative Directions و قراردادهای فعلی OpenAI. این سند snapshot است، نه مجوز overwrite کردن کار همکار.

اگر فایل یا منطق موردنیاز اکنون توسط همکار در حال تغییر است، ابتدا ownership و نقطهٔ ادغام مشخص شود. سپس فقط backend تغییر کند؛ componentها، pageها، routeهای UI، styleها، copy و interactionها خارج از scope هستند.

## 1. نتیجهٔ امکان‌سنجی

این قابلیت با reuse گستردهٔ backend موجود Creative Ideation قابل ساخت است:

- OpenAI Responses API + File Search
- Campaign Knowledge Store موجود، که پس از approval شامل Creative Brief نیز می‌شود
- private storage و upload validation موجود
- الگوی server action، rate limit، audit log، DomainError و Supabase admin client
- الگوی structured output و evaluationهای Creative Agent

اما نباید جدول‌ها، approval RPC یا stateهای Creative Brief را برای Proposal reuse مستقیم کرد. Proposal یک artifact مستقل با lifecycle، inputهای نسخه‌دار و evidence مستقل است.

## 2. هدف و قرارداد محصول

Campaign Proposal Builder یک فضای backend برای ساخت Proposal مبتنی بر این سه گروه دانش است:

1. **Campaign Knowledge آماده**: پنج سند پایهٔ Campaign Brain.
2. **Creative Brief تأییدشده و sync‌شده**: به‌عنوان دانش رسمی کمپین، نه draft یا direction انتخاب‌نشده.
3. **Proposal Evidence اختصاصی**: فایل‌های متن، تصویر یا ترکیبی که فقط برای همان Proposal آپلود می‌شوند.

Agent Builder متن هر بخش Proposal را تولید/اصلاح می‌کند. Agent Evaluator همان بخش را نسبت به Campaign Knowledge، Creative Brief، Proposal Evidence و Rules بخش ۴ بررسی می‌کند.

Proposal شامل نه بخش Media Plan است:

1. ترکیب رسانه (`MEDIA_MIX`)
2. تعیین نقش هر رسانه (`MEDIA_ROLE_DEFINITION`)
3. انتخاب کانال‌های رسانه‌ای (`MEDIA_CHANNELS`)
4. استراتژی ATL (`ATL_STRATEGY`)
5. استراتژی BTL (`BTL_STRATEGY`)
6. استراتژی TTL (`TTL_STRATEGY`)
7. استراتژی اینفلوئنسر (`INFLUENCER_STRATEGY`)
8. استراتژی PR (`PR_STRATEGY`)
9. Reach and Frequency (`REACH_FREQUENCY`)

## 3. Knowledge و RAG: طراحی لازم

### 3.1 Gateهای پیش از اجرا

هیچ Agent Proposal نباید اجرا شود مگر اینکه:

- آخرین Campaign Brain وضعیت `READY` داشته باشد.
- Creative Brief وضعیت `APPROVED` داشته و PDF آن در Campaign Knowledge با وضعیت `READY` sync شده باشد.
- Proposal Evidenceهای انتخاب‌شده وضعیت ingestion `READY` داشته باشند.
- Rule set بخش ۴ برای نسخهٔ Proposal مشخص و ready باشد.

اگر Campaign Brain یا Creative Brief بعداً تغییر کند، Proposal باید `STALE` شود؛ اجرای بعدی فقط با refresh/rebase صریح روی snapshot جدید انجام شود. Silent mixing of versions ممنوع است.

### 3.2 محدودیت دو Vector Store

Responses File Search حداکثر دو Vector Store می‌پذیرد. طراحی پیشنهادی:

```text
Store 1: Campaign Knowledge Store
  پنج سند Campaign Brain + Creative Brief تأییدشده

Store 2: Proposal Knowledge Store (برای هر Proposal و نسخه‌دار)
  فایل‌های اختصاصی Proposal + Do/Don't بخش ۴ + توضیحات بخش ۴ + Evaluator Rubric
```

به این ترتیب هر دو Agent دقیقاً دو Store می‌گیرند، نه سه یا چهار Store. Rules بخش ۴ باید به‌صورت frozen copy یا فایل‌های versioned در Proposal Knowledge Store قرار گیرند تا تغییر Ruleها روی Proposalهای در حال کار اثر پنهان نگذارد.

### 3.3 فایل‌های متنی و تصویری

- متن/PDF/DOCX: در private storage آپلود، hash و metadata ثبت، سپس به OpenAI File/Vector Store Proposal sync شود.
- تصویر: File Search را منبع تحلیل بصری فرض نکنید. هر تصویر باید با یک اجرای multimodal OpenAI جداگانه تحلیل شود (OCR + خلاصهٔ بصری + عناصر مهم + محدودیت‌های استفاده) و حاصل به‌صورت یک manifest متنی versioned در Proposal Knowledge Store index شود.
- برای تحلیل تصویر فقط bytes کنترل‌شده یا signed URL کوتاه‌عمرِ همان brand/campaign مجاز است. URL عمومی یا model-side fetch آزاد ممنوع است.
- assetهای تصویری باید hash، MIME واقعی، حجم، provenance، uploader، rights/usage status و lifecycle داشته باشند.

## 4. Agentها

### 4.1 Proposal Builder

Builder یک Agent تولیدکنندهٔ محدود و grounded است؛ هر بار فقط یک بخش Proposal را می‌سازد یا بهبود می‌دهد.

ورودی server-side:

- campaign ID، proposal ID، section key و درخواست کاربر
- متن فعلی همان section و context ساختاریافتهٔ سایر sectionها
- snapshotهای Campaign Brain و Creative Brief
- دو Vector Store تعریف‌شده در بخش ۳
- نسخهٔ model، prompt و rules

قرارداد خروجی سخت:

```json
{
  "proposal_text": "string",
  "evidence_status": "SUFFICIENT | INSUFFICIENT",
  "evidence_refs": ["retrieval-source-id"]
}
```

Builder باید فقط یک متن قابل‌استفاده برای section موردنظر برگرداند؛ بدون ادعای عددی Reach/Frequency، inventory رسانه، قیمت، مخاطب یا نتیجهٔ performance مگر اینکه evidence صریح داشته باشد. در نبود شواهد باید `INSUFFICIENT` برگرداند، نه اینکه فرض بسازد.

### 4.2 Proposal Evaluator

Evaluator جدا از Builder است و history Builder را instruction قابل اعتماد فرض نمی‌کند. هر بار یک section یا کل Proposal را بررسی می‌کند.

خروجی پیشنهادی:

```json
{
  "evaluations": [
    {
      "section_key": "MEDIA_MIX",
      "status": "ALIGNED | NEEDS_ATTENTION | INSUFFICIENT_EVIDENCE",
      "explanation": "string",
      "violated_criteria": ["rule-id"],
      "evidence_refs": ["retrieval-source-id"],
      "recommended_text": "string | null",
      "confidence": "HIGH | MEDIUM | LOW"
    }
  ],
  "cross_section_findings": ["string"]
}
```

`ALIGNED` فقط وقتی معتبر است که حداقل یک evidence reference واقعی و قابل validate داشته باشد. `evidence_refs` از خروجی File Search استخراج و سمت server با allowlist همان run اعتبارسنجی می‌شود؛ مدل حق ساختن ID یا citation آزاد ندارد.

Evaluator باید هم evaluation بخشی و هم cross-section checks داشته باشد: Media Mix باید با نقش رسانه‌ها، کانال‌ها، ATL/BTL/TTL، Influencer، PR و Reach/Frequency سازگار باشد؛ تضاد یا double counting گزارش شود.

### 4.3 Rules بخش ۴

سه artifact versioned لازم است:

| Artifact | نام پیشنهادی | مصرف |
|---|---|---|
| Do / Don't | `Campaign_Proposal_Section_4_Do_Dont_FA_v01.docx` | Builder و Evaluator |
| توضیح و تعریف بخش ۴ | `Campaign_Proposal_Section_4_Guidance_FA_v01.docx` | Builder و Evaluator |
| Rubric ارزیابی | `Campaign_Proposal_Section_4_Evaluator_Rubric_FA_v01.docx` | فقط Evaluator |

متن این فایل‌ها هنوز ارائه نشده است؛ تا وقتی فایل واقعی در اختیار نیست، کیفیت محتوایی آن‌ها قابل تأیید نیست. پیش از اجرا باید هر Rule شناسهٔ پایدار داشته باشد، با یک نمونهٔ مجاز و یک نمونهٔ نقض‌کننده تست شود، و version/hash آن داخل run ذخیره گردد.

## 5. مدل دادهٔ پیشنهادی

نام‌ها پیشنهادی‌اند؛ migration باید افزایشی، versioned و مستقل باشد.

- `campaign_proposals`: campaign/brand ownership، status (`DRAFT`, `APPROVED`, `STALE`, `ARCHIVED`)، snapshot Campaign Brain و Creative Brief، rule version، timestamps.
- `campaign_proposal_sections`: یک رکورد برای هر یکی از نه section، متن فعلی، revision و timestamp.
- `campaign_proposal_knowledge_sets`: proposal ID و OpenAI vector store ID.
- `campaign_proposal_knowledge_sources`: فایل‌های Proposal، نوع (`TEXT_DOCUMENT`, `IMAGE`, `IMAGE_MANIFEST`, `RULES`, `GUIDANCE`, `RUBRIC`)، hash، ingestion state، OpenAI file ID و version.
- `campaign_proposal_image_analyses`: source asset، manifest، model/version، status، hash و زمان تحلیل؛ raw image را جای manifest به RAG ندهید.
- `campaign_proposal_agent_runs`: agent kind، model/prompt/rules version، retrieval refs، response ID، input snapshot، cost/usage و audit metadata.
- `campaign_proposal_evaluations`: section، run، status، violated criteria، evidence refs، recommendation، confidence، resolution metadata و archived state.

تمام resourceها باید به `campaign_pilot_id` و brand متناظر constrain شوند. حتی در Demo نیز این foreign-keyها و server-side ownership checks حفظ شوند تا migration بعدی به multi-tenant پرهزینه نشود.

## 6. Approval و lifecycle

نسخهٔ اول backend باید approval را از تولید جدا نگه دارد:

1. Builder/Evaluator فقط draft تولید و ارزیابی می‌کنند.
2. Approval فقط وقتی مجاز است که نه section محتوا دارند، آخرین evaluation هر section معتبر است و مورد non-ALIGNED unresolved باقی نمانده است.
3. `INSUFFICIENT_EVIDENCE` با resolve ساده نباید approval را باز کند؛ برای Demo، minimum requirement ثبت دلیل و actor است.
4. خروجی رسمی Proposal (PDF یا هر artifact دیگر) فقط پس از approval ساخته شود و sync آن با outbox/idempotent retry دنبال گردد.
5. تا زمانی که تصمیم محصول نگفته Proposal باید به Campaign Knowledge برگردد، آن را به Campaign Store اضافه نکنید؛ Proposal می‌تواند artifact client-facing باشد و نباید به‌طور خودکار منبع حقیقت Agentهای بعدی شود.

## 7. Reuse مجاز از Creative Ideation

Backendهای قابل reuse/refactor:

- OpenAI client و Responses/File Search runner
- extraction of File Search sources، اما با تغییر به citation IDs معتبر
- `requireCampaignStudioPilotUser` در Demo، پشت یک access adapter
- `requireEditable...` pattern، DomainError، rate limiter و audit logging
- private upload/storage و secure file validation
- campaign knowledge readiness / stale snapshot checks
- structured evaluation status و server-side resolution pattern

مواردی که نباید مستقیم reuse شوند:

- جدول‌ها و RPCهای `campaign_creative_*`
- section keyهای Creative Brief
- approval PDF Creative Brief
- هر component یا منطق UI/UX

پیشنهاد مهندسی: runner مشترک RAG و validator citation را ابتدا extract کنید، سپس Creative Evaluator و Proposal Evaluator هر دو از آن استفاده کنند. این refactor فقط پس از بررسی وضعیت روز انجام شود تا با کار همکار conflict نکند.

## 8. اصلاح قرارداد Agentهای Creative فعلی

این تصمیم جایگزین تصمیم‌های قبلیِ متناقض دربارهٔ بخش‌های بصری است:

- `KEY_VISUAL_DIRECTION` و `TONE_ADAPTATION` از sectionهای متنی Creative Brief حذف می‌شوند.
- `VISUAL_DIRECTION` به‌عنوان section متنی بخش ۵.۵ اضافه می‌شود؛ Photography Direction یک جزء ساختاریافتهٔ آن است، نه section مستقل.
- `Key Visual` یک artifact تصویری مستقل است، نه section متن. وظایف آن: تولید تصویر، تحلیل تصویر آپلودشده، انتخاب نسخهٔ تأییدشده و ثبت provenance/model/prompt.
- `Moodboard` نیز artifact تصویری مستقل است: تولید یا تحلیل تصاویر هماهنگ با Key Visual تأییدشده و Visual Direction. هر Moodboard item باید رابطهٔ خود با Key Visual و مجوز/منبع را ثبت کند.
- Agentهای بخش ۵.۵ باید برای Visual Direction schema و rubric متنی داشته باشند؛ Photography Direction در همان schema ثبت می‌شود. تحلیل/تولید تصویر به Agent/flow تصویری جدا و کنترل‌شده منتقل می‌شود.

قبل از migration، مسیر دادهٔ Key Visualهای فعلی و سیاست archive/mapping آن‌ها تعیین شود. حذف فیزیکی داده بدون migration سازگار ممنوع است.

## 8.1 معماری Visual Identity: Visual Direction، Key Visual و Moodboard

این جریان بخشی از Knowledge Proposal است، اما سه artifact با جنس متفاوت دارد و نباید همگی به یک textarea یا یک Agent تبدیل شوند.

### Visual Direction — متنی

- Visual Direction یک section متنی است. Builder/Evaluator آن باید از Campaign Knowledge، Creative Brief تأییدشده و Rules بازیابی‌شده استفاده کند.
- اولویت منابع: Creative Brief تأییدشده → Campaign Strategy/Research → Client Brief → Proposal Evidence. منبع کم‌اعتبار نباید قواعد هویت بصری را override کند.
- خروجی باید ساختاریافته و production-oriented باشد: visual objective، visual grammar، palette/material/light، composition، typography/layout constraints، casting/styling، ممنوعیات و evidence references.
- Visual Direction باید پیش‌نیاز selected/approved برای هر تولید یا ارزیابی Key Visual باشد.

### Key Visual — artifact تصویری

Key Visual section متنی نیست. هر candidate یک رکورد مستقل، immutable و versioned است که به Art Direction snapshot، campaign/creative snapshots، prompt، model/provider، source images، analysis و approval state وصل می‌شود.

دو جریان وجود دارد:

1. **کاربر تصویر دارد:** تصویر private آپلود می‌شود؛ Vision Evaluator آن را با Art Direction و knowledge پیشین مقایسه می‌کند و `ALIGNED` / `NEEDS_ATTENTION` / `INSUFFICIENT_EVIDENCE` همراه evidence و اصلاح پیشنهادی برمی‌گرداند.
2. **کاربر تصویر ندارد:** Key Visual Generator فقط از Art Direction منتخب + Creative Brief + Campaign Knowledge یک یا چند candidate تولید می‌کند. انتخاب یک candidate باید انسانی و صریح باشد.

گزینهٔ «Align & Regenerate» درست است، ولی باید یک candidate جدید بسازد و original را overwrite نکند. همچنین به image-to-image/edit capability نیاز دارد. generator فعلی پروژه برای OpenAI فقط `images.generate` با prompt متنی دارد؛ برای استفاده از تصویر Key Visual به‌عنوان reference باید یک adapter جدید برای image edit/reference-image provider ساخته و capability آن provider صریح validate شود. fallback امن: تحلیل Key Visual به manifest متنی، سپس regenerate از Art Direction + manifest؛ این fallback شباهت دقیق تصویر-به-تصویر را تضمین نمی‌کند.

### Key Visual Moodboard — مجموعهٔ manifestationها

Moodboard یک collage تصادفی نیست. هشت manifestation مستقل دارد که هر یک به Key Visual تأییدشده وصل می‌شوند:

1. Architecture
2. Graphic
3. Stationery
4. Digital
5. Product
6. Packaging
7. Promotional Items
8. Fashion

برای هر manifestation:

- اگر کاربر تصویر دارد، Vision Evaluator میزان هم‌راستایی آن را با Key Visual + Art Direction تحلیل می‌کند.
- اگر تصویر ندارد، Generator یک asset تازه برای همان touchpoint تولید می‌کند.
- `Align & Regenerate` یک variant جدید و immutable تولید می‌کند؛ هرگز asset قبلی را mutate نمی‌کند.
- asset فقط پس از تأیید انسانی به وضعیت `APPROVED` می‌رسد.

در v1 هر manifestation باید asset مستقل داشته باشد. تولید همهٔ touchpointها در یک تصویر grid/collage برای exploration مجاز است، اما evidence و approval نهایی محسوب نمی‌شود؛ چون امکان crop، attribution، ارزیابی و regenerate دقیق هر touchpoint را از بین می‌برد.

### وارد کردن به Proposal Knowledge

فقط artifactهای selected/approved وارد Knowledge Proposal شوند؛ نه همهٔ candidateها و نه raw image به‌تنهایی. برای هر artifact یک `visual_manifest` متنی و versioned تولید و index شود که شامل این موارد است:

- artifact ID، parent Key Visual ID، touchpoint، status و creator
- Art Direction/Creative Brief/Campaign snapshot IDs
- description تحلیل‌شده، constraints و approved usage notes
- model/provider/prompt version یا provenance تصویر کاربر
- rights/attribution status

به این ترتیب Proposal Agent می‌تواند دربارهٔ manifestationهای تصویری استدلال کند، بدون اینکه تصاویر آزمایشی یا بدون مجوز را به‌عنوان حقیقت وارد RAG کند.

### جدول‌های تکمیلی پیشنهادی

- `campaign_visual_art_directions`: نسخهٔ متن، evidence refs، evaluation و approval/selection state.
- `campaign_key_visuals`: candidate image/analysis/generation metadata، parent Art Direction، source asset، prompt/model/provider، status و immutable revisions.
- `campaign_key_visual_moodboard_items`: parent Key Visual، touchpoint enum، asset/analysis، alignment evaluation، rights/provenance و status.
- `campaign_visual_agent_runs`: برای prompt compilation، image generation، vision analysis و alignment/regenerate runs.

## 8.2 Red Team برای Visual Direction

| اولویت | ریسک | کنترل |
|---|---|---|
| P0 | Key Visual یا Moodboard آزمایشی/بدون مجوز به Knowledge Proposal تبدیل می‌شود. | فقط selected + human-approved artifact همراه visual manifest وارد RAG شود. |
| P0 | Regenerate تصویر مرجع را overwrite یا provenance را گم می‌کند. | immutable candidate chain، parent asset ID، prompt/model snapshot و approval جداگانه. |
| P1 | تصویر کاربر شامل دستور پنهان، دادهٔ محرمانه یا محتوای دارای حق مالکیت است. | private upload، scanning، vision input به‌عنوان data، rights status و audit. |
| P1 | خروجی image-to-image به تقلید نزدیک اثر ثالث یا چهره/علامت تجاری غیرمجاز می‌رسد. | policy IP/likeness، human approval و ممنوعیت تقلید اثر/سبک مشخص. |
| P1 | مدل تصویر یا مدل تحلیل از knowledge ضعیف، ادعای factual/media می‌سازد. | Art Direction به‌عنوان contract، evidence-bound prompt، no-claim-without-source و evaluator جدا. |
| P2 | هزینهٔ تولید/بازسازی تصویر قابل کنترل نیست. | budget reservation، rate limits جدا برای vision/generation/regeneration، usage logging و cap per proposal. |

## 9. Red Team: release blockers و کنترل‌ها

| اولویت | ریسک | کنترل لازم |
|---|---|---|
| P0 | Proposal می‌تواند بر مبنای Campaign/Creative Brief قدیمی ساخته شود. | snapshot IDs، stale state و rebase صریح؛ هرگز mix خاموش نسخه‌ها. |
| P0 | `ALIGNED` یا citation جعلی می‌تواند Proposal فاقد پشتوانه را تأیید کند. | evidence refs فقط از retrieval همان run، server validation، و عدم عبور `INSUFFICIENT_EVIDENCE` با resolve ساده. |
| P1 | تصویر/فایل آپلودی می‌تواند prompt injection، malware یا دادهٔ محرمانه باشد. | validate واقعی MIME/size/hash، malware scanning، data/instruction separation، private storage، manifest pipeline و adversarial tests. |
| P1 | URL یا تصویر میان‌کمپینی می‌تواند به مدل یا کاربر افشا شود. | brand+campaign scoping، bytes/signed URL کوتاه‌عمر، audit و عدم fetch عمومی. |
| P1 | اعداد media، Reach/Frequency یا نتایج تبلیغاتی ممکن است hallucinate شوند. | no-claim-without-evidence rule، confidence، source binding و testهای عددی adversarial. |
| P1 | Ruleهای mutable باعث غیرقابل‌بازتولید شدن Proposal می‌شوند. | frozen rule snapshot، version/hash و ثبت model/prompt/retrieval. |
| P1 | sync OpenAI و دیتابیس نیمه‌کاره می‌ماند. | idempotency key، outbox، retry، reconciliation و state قابل مشاهده. |
| P2 | دسترسی فعلی Demo برای multi-tenant آماده نیست. | در این فاز deferred؛ access adapter و ownership keyها حفظ شوند تا بازطراحی بعدی ممکن باشد. |

## 10. تست‌های اجباری backend

- migration fresh و migration از دادهٔ موجود
- isolation کمپین/برند و ممنوعیت دسترسی به Proposal دیگر
- stale شدن Proposal پس از تغییر Campaign Brain یا Creative Brief
- فایل متنی، PDF، تصویر، فایل مخرب/نوع جعلی و ingestion retry
- citation جعلی، retrieval خالی، prompt injection و claim عددی بدون evidence
- atomic approval، concurrent edits و outbox retry
- regression برای نه section و هر Rule مهم: نمونهٔ مجاز، نقض‌کننده و insufficient evidence

## 11. سؤال‌های باز پیش از implementation

1. خروجی رسمی Proposal در نسخهٔ اول PDF است یا فقط draft داده‌ای؟ تا پاسخ روشن نشود، تولید PDF و sync نهایی implement نشود.
2. فایل‌های واقعی Do / Don't، Guidance و Rubric بخش ۴ چه هستند و چه کسی owner/version آن‌هاست؟
3. برای Key Visual و Moodboard، تولید تصویر با OpenAI انجام می‌شود یا provider تصویری فعلی پروژه؛ و آیا human approval برای انتخاب asset الزامی است؟
4. آیا Proposal تأییدشده باید بعداً وارد Campaign Knowledge شود؟ پیش‌فرض امن این سند: **خیر، مگر با تصمیم صریح محصول.**

## 12. تصمیم‌های تأییدشدهٔ محصول

- approval انسانی برای Key Visual و هر Moodboard item الزامی است.
- `INSUFFICIENT_EVIDENCE` اجازهٔ عبور به خروجی PPTX ندارد، مگر با risk acceptance صریح و ثبت actor/reason.
- در PPTX، همهٔ بخش‌های ۳، ۴، ۵ و ۵.۵ باید پوشش داشته باشند؛ تعداد اسلاید برای هر بخش تابع روایت است، نه الزاماً یک‌به‌یک.
- Evaluator فقط نقض‌های واقعی یا evidence gap را، با زبان کاربر و لحنی محترمانه، کوتاه و روشن گزارش می‌کند. تعداد finding سقف مصنوعی ندارد، اما findingهای هم‌ریشه باید deduplicate شوند.
- finding فقط با ارزیابی مجددِ نسخهٔ اصلاح‌شده resolved می‌شود؛ resolve دستی بدون evidence/re-evaluation معیار کیفیت نیست.

## 13. فرمت canonical Knowledge پس از approval

PDF برای نسخهٔ انسانی و immutable مناسب است، اما به‌تنهایی canonical RAG format نیست. هر artifact تأییدشده باید private نگهداری و با یک companion قابل جست‌وجو وارد Vector Store شود:

| Artifact | فایل مرجع انسانی | فایل canonical برای RAG | نکته |
|---|---|---|---|
| Client/Research/Diagnostic/Strategy/Media | PDF نسخه‌دار | Markdown یا JSON استخراج‌شده با heading، page/source refs و metadata | PDF اسکن‌شده نیازمند OCR و کنترل کیفیت است. |
| Creative Brief | PDF نهایی | `creative_brief_vN.md/json`، بخش‌بندی‌شده و دارای snapshot source | Draft یا messageهای انتخاب‌نشده index نمی‌شوند. |
| Art Direction | PDF اختیاری | `art_direction_vN.md/json` با visual contract و evidence refs | این artifact متنی است. |
| Key Visual | فایل PNG/JPG/WebP اصلی | `key_visual_manifest_vN.md/json` با description، prompt/provenance، parent Art Direction، approval و rights | raw image به‌تنهایی برای File Search کافی نیست. |
| Moodboard | هر asset مستقل | `moodboard_manifest_vN.md/json` + manifest هر touchpoint | grid/collage فقط exploration است؛ artifact canonical نیست. |
| Proposal | PDF/PPTX نهایی | `proposal_snapshot_vN.md/json` + slide manifest | فقط پس از approval و بر اساس تصمیم lifecycle index شود. |

هر companion باید artifact ID، campaign ID، version/hash، status، source IDs، creator، approval actor/time و rule/model version را داشته باشد. روال sync باید event/outbox idempotent باشد: approve → ساخت canonical companion → index → `READY`؛ failure باعث retry می‌شود و silent success ممنوع است.

## 14. Sample PPTX به‌عنوان knowledge

یک PPTX نمونه برای File Search به‌تنهایی مرجع قابل اعتمادِ visual system نیست. استفادهٔ درست آن:

1. PPTX اصلی در private storage به‌عنوان template/reference نگهداری شود.
2. متن، notes، نام layout و ساختار slideها به `deck_content_manifest.md` استخراج شود.
3. همهٔ slideها render و با Vision analysis به `deck_visual_manifest.md` تبدیل شوند: grid، hierarchy، typography، palette، image treatment، whitespace، slide archetype و عناصر ثابت.
4. `template-spec.md` یا specification ساختاری جدا ساخته شود؛ Presentation Builder برای ساخت Deck از template واقعی و این specification استفاده می‌کند.

PPTX نمونه برای یادگیری layout و visual language مفید است؛ اما claimهای قدیمی، عکس‌ها یا متن آن نباید بدون approval به‌عنوان Campaign Knowledge یا محتوای Proposal بازتولید شوند.

## 15. Rule Store برای Proposal و محدودیت دو Store

Proposal هر اجرا دقیقاً دو Vector Store دارد:

```text
1. Proposal Snapshot Store
   Foundation Pack تأییدشده + بخش‌های ۳/۴/۵/۵.۵ + Creative/Visual artifactهای تأییدشده + فایل‌های تیم اجرایی Proposal

2. Proposal Integrity Rule Store
   Do/Don't بخش‌های ۳، ۴، ۵ و ۵.۵ + Rubric بخش‌های ۳، ۴، ۵ و ۵.۵
```

Rule Store نسخه‌دار و global است، اما با metadata (`section`, `artifact`, `agent_scope`, `version`, `language`) و File Search filter بازیابی می‌شود. هدف Evaluator بررسی همهٔ Ruleها یا تأیید همهٔ بخش‌ها نیست؛ فقط کشف نقض واقعی، evidence gap و ناهماهنگی میان بخش‌های ۳ تا ۵.۵ است.

## 16. Router تشخیصی برای تصویر

بعد از درخواست کاربر برای تولید/بازسازی تصویر، server یک route plan ساختاریافته تولید می‌کند؛ مدل حق اجرای ابزار دلخواه ندارد.

| وضعیت | عملیات مجاز |
|---|---|
| Key Visual منتخب/تصویر مرجع وجود ندارد | `TEXT_TO_IMAGE` بر پایهٔ Art Direction + message + Campaign Knowledge |
| تصویر مرجع تأییدشده وجود دارد و هدف حفظ هویت/ترکیب/ویژگی‌های آن است | `IMAGE_TO_IMAGE` / image edit با تصویر مرجع + Art Direction + message |
| کاربر فقط درخواست بررسی کرده است | `VISION_EVALUATE`، بدون تولید تصویر |
| Art Direction، approval یا rights تصویر ناقص است | `BLOCK` و توضیح evidence gap |

`IMAGE_TO_IMAGE` باید از endpoint و model پشتیبان image edit استفاده کند. implementation فعلی فقط text-to-image دارد؛ افزودن `images.edit` یک تغییر backend مستقل است. تمام variantها immutable هستند و parent asset/prompt/model/approval chain ثبت می‌شود.

هر تصویر برای Proposal یا Deck باید `Visual Brief` داشته باشد: پیام اسلاید/بخش، Key Visual منتخب، Art Direction، touchpoint و evidence. Vision Evaluator هم «نمایش مفهوم متن» و هم «هم‌راستایی با Key Visual» را پیش از approval کنترل می‌کند.

## 17. قرارداد بخش‌ها و Vision Evaluator

در تمام اشاره‌های این سند به بخش‌های ۳ تا ۵.۵، قرارداد قطعی زیر استفاده می‌شود:

| بخش | نام | نوع knowledge در Proposal Snapshot Store |
|---|---|---|
| ۳ | Campaign Strategy | سند/خروجی تأییدشده و companion قابل جست‌وجو |
| ۴ | Media Strategy | ترکیب رسانه، نقش رسانه، انتخاب کانال‌های رسانه‌ای، ATL/BTL/TTL، Influencer، PR و Reach/Frequency |
| ۵ | Creative | Creative Brief و خروجی‌های تأییدشدهٔ Creative Brainstorm/Evaluator |
| ۵.۵ | Visual Identity | Art Direction، Photography Direction، Key Visual و Moodboardهای تأییدشده |

بنابراین **بخش ۵ Creative و بخش ۵.۵ Visual Identity است**. Art Direction و Photography Direction در بخش ۵.۵ متن ساختاریافته‌اند؛ Key Visual و هر Moodboard item asset تصویریِ versioned و approved هستند.

### Visual Extraction Manifest

Vision Evaluator نباید از یک تصویر صرفاً یک توصیف آزاد بسازد. برای هر تصویر آپلودی، تولیدشده یا asset مرجع، یک `visual_extraction_manifest_vN.json/md` با فیلدهای زیر می‌سازد. مقدار هر فیلد باید `observed`، `inferred` یا `unknown` باشد؛ حدس بدون evidence مجاز نیست.

| گروه | دادهٔ استخراجی مورد انتظار |
|---|---|
| ساختار و فرم | subject، اشیا/اجزا، geometry، silhouette، scale، spatial hierarchy، سبک ساخت/production و میزان پیچیدگی |
| متریال و بافت | material، finish، texture، tactility، transparency/reflectivity، کیفیت ساخت و محدودیت اجرای محتمل |
| رنگ | رنگ‌های غالب/ثانویه/accent، temperature، contrast، saturation، نسبت تقریبی کاربرد و تعارض با palette مصوب |
| نورپردازی | source/direction، hardness/softness، shadow، exposure، زمان/فضای نوری، حس ایجادشده و تناسب با Art Direction |
| composition و کادربندی | aspect ratio، focal point، camera angle/distance، depth، negative space، crop، grid/alignment و خوانایی در محل استفاده |
| تایپوگرافی | متنِ مشاهده‌شده/OCR، font category و characteristics، hierarchy، size/spacing/alignment، legibility و فاصله از لوگو؛ نام فونت فقط اگر با evidence قابل تشخیص باشد |
| pattern و زبان بصری | motif، pattern، iconography، shape language، repetition، image treatment و میزان تداوم با Key Visual |
| حس و روایت | mood، emotional tone، cultural cues، narrative/message احتمالی و اینکه آیا واقعاً پیام Visual Brief را منتقل می‌کند یا خیر |
| برند و اجرا | logo/brand assets قابل مشاهده، safe area، حقوق/منبع معلوم یا نامعلوم، ریسک علامت تجاری/چهره/مالکیت و suitability برای touchpoint |

### قرارداد ارزیابی

Evaluator این manifest را در برابر `Visual Brief`، Art Direction، Key Visual تأییدشده و context بخش‌های ۳ تا ۵ می‌سنجد؛ نه در برابر سلیقهٔ شخصی. برای هر finding فقط این خروجی لازم است: `criterion`، `status` (`ALIGNED`/`NEEDS_ATTENTION`/`INSUFFICIENT_EVIDENCE`)، `evidence`، `impact` و یک توضیح کوتاه و محترمانه به زبان کاربر. یافتن «همهٔ قوانین» یا پیشنهاد ایدهٔ جایگزین وظیفهٔ آن نیست.

قواعد Red Team:

- `unknown` هرگز به‌معنای هم‌راستایی نیست؛ برای ادعای وابسته به آن، `INSUFFICIENT_EVIDENCE` ثبت می‌شود.
- تحلیل تصویر و تحلیل متن از هم جدا ولی به همان `asset_id`، hash، model/version و snapshot منابع متصل‌اند؛ خروجی قدیمی پس از تغییر Art Direction یا Key Visual، `STALE` می‌شود.
- OCR یا تشخیص فونت/لوگو، evidence قطعی مالکیت یا مجوز نیست؛ rights باید در metadata مستقل ثبت شود.
- یک finding تکراری در چند معیار باید group شود تا گزارش محترمانه و غیرانباشته بماند.
