# Vibe Coding Handoff — Campaign Proposal Builder Backend

## مأموریت و قفل اجرای روز پروژه

Proposal Builder یک Agent تولیدکنندهٔ آزاد برای تیم اجرایی نیست؛ **Evaluator/Integrity Engine** برای Proposalهای تیم اجرایی است. پیش از اجرا، وضعیت branch/commit، schema، migrationهای اعمال‌شده، Campaign/Creative/Visual lifecycle، OpenAI client و تغییرات همکار بررسی شود. اگر contract فعلی با این سند تعارض دارد، یا UI patch همکار در حال تغییر است، کدنویسی متوقف و گزارش دقیق به کاربر داده شود. این تحویل backend-only است؛ UI/UX تغییر نمی‌کند.

## ورودی معتبر و Gate

Proposal فقط وقتی ارزیابی یا به Deck تبدیل می‌شود که این‌ها approved و `READY` باشند:

- Foundation Pack: Client Brief، Research Report، Strategic Diagnostic، Campaign Strategy (۳) و Media Strategy (۴).
- Creative Strategy بخش ۵ و Visual Identity بخش ۵.۵.
- فایل‌های اجرایی اختصاصی Proposal، ingestion‌شده و دارای provenance/rights.

کمبود evidence در این مرحله نباید با تولید محتوا جبران شود؛ Proposal به مرحلهٔ Deck نمی‌رسد. هر منبع version/hash دارد و هر تغییر upstream، Proposal را `STALE` می‌کند.

## نه بخش Media Strategy

`MEDIA_MIX`، `MEDIA_ROLE_DEFINITION`، `MEDIA_CHANNELS`، `ATL_STRATEGY`، `BTL_STRATEGY`، `TTL_STRATEGY`، `INFLUENCER_STRATEGY`، `PR_STRATEGY` و `REACH_FREQUENCY`.

`MEDIA_CHANNELS` یعنی کانال‌های رسانه‌ای، نه کانال فروش/توزیع. ادعای inventory، هزینه، reach/frequency یا performance بدون evidence صریح ممنوع است.

## دو Vector Store و Rule Registry

هر Proposal دقیقاً دو Store می‌گیرد:

1. **Proposal Snapshot Store**: Foundation Pack + approved بخش‌های ۵ و ۵.۵ + فایل‌های تیم اجرایی Proposal + companionهای versioned.
2. **Proposal Integrity Rule Store**: Do/Don't و Rubric نسخه‌دار بخش‌های ۳، ۴، ۵ و ۵.۵.

Rule Store global اما retrieval آن فیلترشده است: `section`, `artifact`, `agent_scope`, `version`, `language`. Agent قرار نیست همهٔ rules یا همهٔ بخش‌ها را تأیید کند؛ فقط نقض واقعی، تعارض و evidence gap را بیابد. Rule version/hash و retrieval IDs هر run ثبت می‌شود.

Proposal Builder در بخش ۶ فقط Evaluator است و Do/Don't + Rubric بخش‌های ۳، ۴، ۵ و ۵.۵ را با Knowledge کامل بخش‌های ۰ تا ۵.۵ مصرف می‌کند. هیچ Ruleی صرفاً به‌دلیل نبودِ پوشش آن در فایل تیم اجرایی finding نمی‌سازد؛ فقط Rule مرتبطی که نقض شده یا evidence لازم برای ادعای مرتبط ندارد گزارش می‌شود.

## Proposal Integrity Evaluator

- ورودی server-side: campaign/proposal/section IDs، نسخهٔ Proposal، دو Store، snapshot/rule/model/prompt IDs.
- هیچ history یا متن uploadشده به‌عنوان instruction قابل اعتماد نیست.
- ارزیابی هم section-specific و هم cross-section است: Media Plan با بخش ۳، Creative بخش ۵ و Visual Identity بخش ۵.۵ هم‌راستا باشد؛ double counting یا تناقض گزارش شود.
- status: `ALIGNED`، `NEEDS_ATTENTION`، `INSUFFICIENT_EVIDENCE`.
- finding: `section_key`, `criterion_id`, `status`, `evidence_refs`, `impact`, `explanation`, `confidence`.
- گزارش فقط به زبان کاربر، محترمانه، کوتاه و روشن است؛ `recommended_text`، بازنویسی یا brainstorming ممنوع است.
- citation فقط از retrieval همان run می‌آید و server آن را validate می‌کند. `ALIGNED` بدون evidence معتبر مجاز نیست.
- finding فقط با ارزیابی مجدد نسخهٔ اصلاح‌شده resolved می‌شود؛ resolve دستی معیار عبور نیست.

## Data و lifecycle

حداقل data model: `campaign_proposals`, `campaign_proposal_sections`, `campaign_proposal_knowledge_sets` (دو store ID)، `campaign_proposal_knowledge_sources`, `campaign_proposal_agent_runs`, `campaign_proposal_evaluations`, `campaign_proposal_image_analyses` و outbox sync. همهٔ رکوردها campaign/brand scoped، versioned و audit-able هستند.

در approval/Deck gate، هیچ `NEEDS_ATTENTION` یا `INSUFFICIENT_EVIDENCE` معتبر نباید باقی بماند؛ استثنا فقط risk acceptance صریح با actor، reason و timestamp است. draftها و Ruleهای mutable به‌طور silent وارد knowledge نمی‌شوند.

## معیارهای Integrity Proposal

Evaluator باید Ruleهای پایهٔ بخش‌های ۳، ۴، ۵ و ۵.۵ را در context صحیح بازیابی کند و فقط این تناقض‌های واقعی را گزارش کند:

- Strategy بخش ۳ با Media Strategy بخش ۴ در مخاطب، پاسخ مطلوب، SMP، پیام، RTB، KPI یا محدودیت‌ها ناسازگار باشد.
- فایل تیم اجرایی با نقش رسانه، انتخاب کانال رسانه‌ای، ATL/BTL/TTL، Influencer، PR یا Reach/Frequency بدون evidence یا با double counting ناسازگار باشد.
- اجرای پیشنهادی Creative بخش ۵ را تکرار/نقض کند یا ادعایی فراتر از شواهد بسازد.
- asset یا پیشنهاد Visual بخش ۵.۵ با Visual Direction/Key Visual یا پیام اجرایی ناهماهنگ باشد.

هر Rule یا Item فقط در صورت ارتباط واقعی با فایل اجرایی Proposal ارزیابی می‌شود. Agent نباید انتظار داشته باشد یک فایل همهٔ Itemهای بخش ۳ یا ۴ را پوشش دهد؛ مورد نامرتبط finding یا evidence gap نیست. Evaluator مجاز نیست صرفاً به‌خاطر نبود جزئیات غیرضروری finding بسازد، اما هیچ ادعای factual/عددی/رسانه‌ای بدون evidence را نیز ALIGNED اعلام نمی‌کند.

## خروجی PPTX با sample-fa.pptx

منبع template: `D:\Arash\Presentation\sample-fa.pptx`. این فایل template ارائهٔ نهایی است؛ template اصلی هرگز overwrite نمی‌شود. Presentation compiler فقط از Proposal approved و artifactهای approved استفاده می‌کند و برای بخش‌های ۳، ۴، ۵ و ۵.۵ coverage manifest می‌سازد؛ تعداد slide تابع روایت است، نه یک اسلاید برای هر section.

برای هر slide یک `slide_content_manifest` و `slide_visual_manifest` لازم است: claim/evidence، source IDs، chosen template slide/layout/placeholder، Visual Brief، Key Visual/Visual Direction version، asset ID، crop، approval و QA status. هر placeholder تصویری inherited که متن «Click icon to add picture» دارد باید با asset approved همان slide پر شود؛ placeholder خالی یا تصویر بدون approval باعث fail خروجی است.

Presentation compiler باید template را با ساختار master/layout اصلی clone کند، نه با بازسازی UI/اسلاید. تصویر placed باید با مفهوم slide و Key Visual/Visual Direction هم‌راستا باشد؛ Vision Evaluator هر دو بُعد را کنترل می‌کند. فقط asset approved یا asset تولیدشده از مسیر تشخیصی بخش ۵.۵ مجاز است.

Gate نهایی: عدم overflow/placeholder خالی، RTL/فونت template، عدم دستکاری لوگو/brand chrome، تصویر با crop معتبر، evidence/approval کامل و عدم `STALE`. اطلاعات داخلی، prompt، QA یا methodology در اسلاید client-facing نمایش داده نمی‌شود.

## تست پذیرش اجباری

- isolation campaign/brand، citation جعلی، retrieval خالی، prompt injection، file/image validation و outbox retry.
- هر نه section و cross-check با ۳/۵/۵.۵؛ ادعاهای عددی بدون source باید fail شوند.
- stale propagation، concurrent edit و rule/model version reproducibility.
- PPTX: template اصلی دست‌نخورده، تمام image placeholderها پر، هر تصویر approved، هر چهار domain ۳/۴/۵/۵.۵ در manifest، و QA موفق قبل از export.

## Red Team — شرط توقف

اگر evaluator citation واقعی validate نمی‌کند، Rule Store کامل ۳/۴/۵/۵.۵ نیست، یا manifest Deck قادر به تشخیص placeholder خالی نیست، خروجی client-facing تولید نشود. Sample PPTX منبع طراحی است، نه منبع fact یا claim کمپین.
