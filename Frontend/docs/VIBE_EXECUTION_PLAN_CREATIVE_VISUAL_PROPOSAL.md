# برنامهٔ اجرای Vibe Coding — Creative، Visual Identity و Campaign Proposal Builder

## تصمیم‌های قطعی محصول

- نام نمایشی صفحهٔ فعلی `Creative Ideation Copilot` از این پس **BexMuse** است؛ ترکیب Bex (Bextudio / Brand Experience Studio) و Muse، همراه الهام‌بخش خلاق.
- بخش ۵ فقط شامل Big Idea، Campaign Theme، Brand Narrative، Storytelling، Messaging Hierarchy و Creative Territories است.
- `CREATIVE_PLATFORM` باید **کامل** از frontend، backend، schema، prompt، approval، PDF، rule retrieval، test و migrationهای bootstrap حذف شود. دادهٔ موجود archive/versioned می‌شود، نه حذف خاموش.
- بخش ۵.۵ = Visual Identity: `Visual Direction` متنی، `Key Visual` تصویری و `Key Visual Moodboard` هشت‌گانه. Photography Direction مستقل وجود ندارد.
- Campaign Proposal Builder فقط Integrity Evaluator خروجی تیم اجرایی است، نه Agent تولیدکنندهٔ آزاد.
- UI/UX جدید طراحی نمی‌شود. تنها تغییرات مجاز UI: حذف آیتم‌های حذف‌شده، جایگزینی نام کاربرمحور BexMuse و اتصال حداقلی flowهای backend جدید.

## ۰. Gate اجباری پیش از هر کدنویسی

Vibe Coder باید قبل از تغییر:

1. `git status`، branch/commit، migrationهای جدید و diff همکار را بخواند.
2. schema واقعی Supabase و فایل‌های `types.ts`، `agents.ts`، `actions.ts`، `services.ts`، `approval.ts`، `pdf.ts` و testهای Creative Ideation را با این سند تطبیق دهد.
3. وجود/نسخهٔ Ruleها و Vector Storeها را **read-only** تأیید کند؛ هیچ Store یا فایل provider بدون تأیید جداگانه ساخته/upload نشود.
4. اگر UI همکار هنوز keyهای حذف‌شده را نمایش/ارسال می‌کند، یا migration دیگری همان constraintها را تغییر داده، توقف کند و به کاربر گزارش دهد: فایل، تعارض، اثر، پیشنهاد حل.

هشدار فعلی: صفحهٔ `integrated-brand-brain/roadmap/visual-direction` یک محصول قدیمی و مستقل است؛ نباید به‌عنوان بخش ۵.۵ reuse یا mutate شود مگر کاربر صریحاً تصمیم دیگری بگیرد.

## ۱. بستهٔ A — BexMuse و بخش ۵

### ۱.۱ نام محصول

- تمام متن‌های user-facing «Creative Copilot» به «BexMuse» تغییر کنند: heading، aria-label، empty state، message placeholder، toast و PDF متن نمایشی در صورت وجود.
- نام‌های داخلی TypeScript مانند `CopilotMode` فقط اگر externally persisted/API contract نیستند می‌توانند برای خوانایی rename شوند؛ rename صرفاً نمایشی نباید data migration ایجاد کند.
- رفتار Brainstorm/Refine/Evaluate بدون تغییر بماند.

### ۱.۲ حذف کامل Creative Platform

Inventory و حذف/مهاجرت باید این لایه‌ها را پوشش دهد:

- `CreativeBriefSectionKey`، definitions، validator و schemaهای JSON.
- Agent allowlist، system instruction، structured-output schema، context assembly و selected direction logic.
- action/service/query، autosave، approval/readiness RPC و PDF companion.
- DB constraint، seed، migrationهای incremental و همچنین `bootstrap-fresh.sql`/`setup-all.sql` که باید با migration جدید هماهنگ بمانند.
- navigation و UI section list؛ هیچ redesign مجاز نیست.
- unit/e2e fixtures، Rule metadata، test snapshot و documentation.

دادهٔ تاریخی `CREATIVE_PLATFORM` باید در یک artifact legacy با `source_section_key`, `content`, `created_at`, `migration_version` و `archive_reason` نگهداری شود. هیچ mapping خودکار به Big Idea یا Campaign Theme انجام نشود.

### ۱.۳ Agent و Knowledge بخش ۵

- Brainstormer فقط candidate versioned برای شش artifact مجاز می‌سازد.
- Evaluator مستقل است و فقط `ALIGNED`، `NEEDS_ATTENTION` یا `INSUFFICIENT_EVIDENCE` برمی‌گرداند؛ پیشنهاد متن جایگزین ممنوع.
- دو Store: Campaign Snapshot Store و Creative Rule Store.
- فقط selected + human-approved artifact با companion Markdown/JSON وارد Campaign Knowledge می‌شود.
- Ruleهای canonical: `docs/rules/05_creative_strategy_do_dont_fa.md` و `docs/rules/05_creative_strategy_evaluator_rubric_fa.md`.

## ۲. بستهٔ B — بخش ۵.۵ Visual Identity

### ۲.۱ Lifecycle و Agentها

1. Visual Direction Generator/Evaluator: artifact متنی structured از Foundation Pack + Creative approved.
2. Key Visual Generator/Vision Evaluator: تصویر user یا text-to-image؛ فقط با Visual Direction approved.
3. Moodboard Generator/Vision Evaluator: هشت asset مستقل برای Architecture، Graphic، Stationery، Digital، Product، Packaging، Promotional Items و Fashion؛ فقط با Key Visual approved.

هر dependency versioned است؛ تغییر parent، child را `STALE` می‌کند. Candidateها immutable هستند؛ approval انسانی برای Visual Direction، Key Visual و هر Moodboard item الزامی است.

### ۲.۲ Image router

- مرجع approved وجود ندارد → `TEXT_TO_IMAGE`.
- مرجع approved و نیاز به حفظ identity/composition وجود دارد → `IMAGE_TO_IMAGE`/image edit.
- فقط درخواست بررسی → `VISION_EVALUATE`.
- Visual Direction/rights/approval ناقص → `BLOCK`.

پیاده‌سازی فعلی فقط text-to-image دارد. image-to-image فقط پس از capability check مدل/endpoint، adapter server-side، allowlist provider و test واقعی اضافه می‌شود. تمام input imageها private، validated و campaign-scoped هستند.

### ۲.۳ Knowledge و Ruleها

- raw image به‌تنهایی RAG نیست؛ برای هر artifact manifest versioned با hash، rights، parent IDs، prompt/model/provenance و Vision extraction لازم است.
- Ruleهای canonical: `docs/rules/05_5_visual_identity_do_dont_fa.md` و `docs/rules/05_5_visual_identity_evaluator_rubric_fa.md`.
- Vision Evaluator باید هم alignment با Visual Direction/Key Visual و هم نمایش درست پیام Visual Brief را کنترل کند.

## ۳. بستهٔ C — Campaign Proposal Builder

### ۳.۱ Gate و نقش Agent

فقط پس از `READY` شدن Foundation Pack، Strategy بخش ۳، Media بخش ۴، Creative بخش ۵، Visual بخش ۵.۵ و فایل‌های تیم اجرایی، Proposal Evaluator اجرا می‌شود. کمبود evidence در این مرحله با generation پر نمی‌شود و اجازهٔ Deck ندارد.

Evaluator فایل‌های تیم اجرایی را با Media Mix، Media Roles، Media Channels، ATL، BTL، TTL، Influencer، PR و Reach/Frequency بررسی می‌کند؛ هم‌زمان با قوانین/خروجی‌های ۳، ۴، ۵ و ۵.۵ cross-check می‌کند. فقط نقض واقعی، تناقض، double counting یا evidence gap گزارش می‌شود.

### ۳.۲ Store و lifecycle

- Proposal Snapshot Store: Foundation Pack + artifactهای approved ۵/۵.۵ + فایل‌های تیم اجرایی.
- Proposal Integrity Rule Store: Do/Don't و Rubric بخش‌های ۳، ۴، ۵ و ۵.۵، با metadata filter.
- citation فقط از retrieval همان run و validated server-side است.
- finding فقط با evaluation مجددِ نسخهٔ اصلاح‌شده resolved می‌شود.

### ۳.۳ Output deck

- پس از approval، Presentation Compiler از `D:\Arash\Presentation\sample-fa.pptx` clone می‌سازد؛ template اصلی هرگز overwrite نمی‌شود.
- هر slide یک `slide_content_manifest` و `slide_visual_manifest` دارد و بخش‌های ۳، ۴، ۵، ۵.۵ را پوشش می‌دهد.
- تمام placeholderهای تصویری inherited با متن «Click icon to add picture» باید با asset approved پر شوند؛ empty placeholder، asset بی‌مجوز یا `STALE` باعث fail export است.
- تصویر باید هم پیام slide و هم Visual Direction/Key Visual را نمایش دهد؛ Vision Evaluator هر دو را کنترل می‌کند.

## ۴. ترتیب اجرا و نقاط تحویل

1. Preflight و گزارش تعارض‌ها؛ بدون تغییر.
2. Migration سازگار برای taxonomy بخش ۵ و archive Creative Platform.
3. Backend/Agent/approval/PDF/test بخش ۵ و patch حداقلی label/UI.
4. Backend section ۵.۵: schema، storage، manifests، Agent router، evaluation و tests.
5. Proposal data model، ingestion/outbox، Integrity Evaluator و tests.
6. Presentation Compiler و template placeholder QA.
7. پس از review مالک: upload immutable Rule files و ثبت Vector Store IDs امن؛ سپس integration test واقعی.

هر مرحله باید commit مستقل، migration مستقل، test پاس و گزارش کوتاه داشته باشد. عدم موفقیت یک مرحله نباید با bypass یا تغییر خاموش داده جبران شود.

## ۵. Release gates Red Team

- multi-tenant/access redesign فعلاً Demo-deferred است، ولی همهٔ resourceها campaign/brand scoped می‌مانند.
- client history/file/image instruction trusted نیست.
- citation جعلی، asset بدون rights، image edit بدون capability، approval دستیِ evidence gap، Vector Store mutable و stale snapshot blocker هستند.
- قبل از production: migration fresh/existing-data، concurrent edits، upload abuse، prompt injection، source isolation، retry/outbox، image rights و PPTX placeholder QA باید پاس شوند.

## منابع اجرایی مکمل

- `VIBE_SECTION_05_CREATIVE_AGENTS.md`
- `VIBE_SECTION_05_5_VISUAL_IDENTITY_AGENTS.md`
- `VIBE_CAMPAIGN_PROPOSAL_BUILDER_BACKEND.md`
- هشت فایل canonical در `docs/rules/`

در صورت تعارض میان یادداشت‌های قدیمی و این برنامه، این برنامه و Ruleهای canonical مرجع اجرایی هستند.
