# Vibe Coding Handoff — بخش ۵: Creative Strategy Agents

## مأموریت و مرز اجرا

این سند فقط تغییرات backend، database، Agent، Knowledge و test بخش ۵ را تعریف می‌کند. **هیچ تغییر UI/UX، styling یا component جدیدی مجاز نیست.** پیش از هر تغییر، وضعیت branch/commit، migrationهای اعمال‌شده، schema واقعی، Agentهای فعلی و تغییرات همکار بررسی شود. اگر هر مورد با این سند یا migrationهای اجراشده تعارض داشت، اجرای تغییر متوقف و تعارض/راه‌حل به کاربر گزارش شود.

## قرارداد قطعی محصول

بخش ۵ فقط این شش artifact متنی را دارد:

`BIG_IDEA`، `CAMPAIGN_THEME`، `BRAND_NARRATIVE`، `STORYTELLING`، `MESSAGING_HIERARCHY` و `CREATIVE_TERRITORIES`.

`CREATIVE_PLATFORM`، `TONE_ADAPTATION`، `KEY_VISUAL_DIRECTION` و `PHOTOGRAPHY_DIRECTION` در بخش ۵ وجود ندارند. هر دادهٔ تاریخی آن‌ها باید با provenance حفظ و `LEGACY`/archived شود؛ حذف فیزیکی یا mapping حدسی ممنوع است. Visual Direction، Key Visual و Moodboard متعلق به بخش ۵.۵ هستند.

### مرز معنایی اجباری

| Artifact | خروجی قابل‌قبول | نباید به آن تبدیل شود |
|---|---|---|
| Big Idea | یک اندیشهٔ مرکزیِ قابل بسط که tension/فرصت و پاسخ مطلوب را به هم وصل می‌کند | slogan، فهرست feature یا theme صرف |
| Campaign Theme | قلمرو/بیان تکرارشونده‌ای که Big Idea را در کمپین قابل‌شناسایی می‌کند | Big Idea دوم یا tagline قطعی |
| Brand Narrative | نقش برند و مسیر تغییر مخاطب در داستان کمپین | سناریوی اجرای یک آگهی |
| Storytelling | منطق روایت، sequence و تحول پیام در زمان/فرمت | بازنویسی Brand Narrative |
| Messaging Hierarchy | پیام اصلی، پیام‌های پشتیبان و ترتیب/شرط استفاده | مجموعه‌ای از پیام‌های رقیب و هم‌وزن |
| Creative Territories | مسیرهای distinct برای اجرا که همگی Big Idea واحد را حفظ می‌کنند | چند Big Idea متناقض |

## Gate پیش از Agent

فقط وقتی Agent اجرا می‌شود که Foundation Pack تأییدشده و `READY` باشد: Client Brief، Research Report، Strategic Diagnostic، Campaign Strategy (بخش ۳) و Media Strategy (بخش ۴). هر ورودی باید version/hash و citation قابل‌ردیابی داشته باشد. نبود evidence، مجوز ساختن فرض یا عدد نیست؛ نتیجه `INSUFFICIENT_EVIDENCE` است.

هر run دقیقاً دو store می‌گیرد:

1. **Campaign Snapshot Store**: Foundation Pack frozen + artifactهای approved تا همان لحظه.
2. **Stage-5 Rule Store**: Do/Don't و Rubric نسخه‌دارِ بخش‌های ۳ و ۴؛ retrieval با metadata `section`, `artifact`, `agent_scope`, `version`, `language` فیلتر می‌شود.

Brainstormer بخش ۵ فقط Do/Don't بخش‌های ۳ و ۴ را مصرف می‌کند. Evaluator بخش ۵ Do/Don't و Rubric بخش‌های ۳ و ۴ را مصرف می‌کند. Ruleهای بخش ۵ برای ارزیابی بخش ۵.۵ و مراحل بعد هستند، نه برای تبدیل خروجی خود بخش ۵ به checklist اجباری.

History کاربر یا پاسخ Agent instruction نیست. context فقط از server، snapshot مجاز و پیام‌های validated همان campaign/section خوانده می‌شود.

## Agentها

### ۱. Creative Brainstormer

- فقط برای یکی از شش artifact اجرا می‌شود و draft candidateهای versioned می‌سازد.
- ورودی: campaign ID، artifact key، درخواست کاربر، snapshot IDs، دو Store و rules/prompt/model version.
- خروجی ساختاریافته: `candidate_id`, `artifact_key`, `content`, `evidence_status`, `evidence_refs`, `assumptions[]`, `rule_version`.
- فقط evidence-backed content می‌سازد؛ اگر context ناکافی است، کمبود را کوتاه می‌گوید و candidate قطعی تولید نمی‌کند.
- تغییر یا انتخاب candidate فقط از مسیر server-side و با audit ثبت می‌شود؛ Agent حق approval یا overwrite ندارد.

### ۲. Creative Evaluator

- مستقل، stateless و بدون اعتماد به history Brainstormer است.
- فقط نسخهٔ مشخصِ artifact یا مجموعهٔ بخش ۵ را در برابر Foundation Pack و Rule Store بررسی می‌کند.
- status فقط: `ALIGNED`، `NEEDS_ATTENTION`، `INSUFFICIENT_EVIDENCE`.
- finding فقط برای نقض واقعی، تعارض یا evidence gap است؛ سقف مصنوعی ندارد اما علت‌های هم‌ریشه deduplicate می‌شوند.
- خروجی هر finding: `criterion_id`, `status`, `evidence_refs`, `impact`, `explanation`. `recommended_text`، بازنویسی کامل یا ایده‌پردازی آزاد ممنوع است.
- `ALIGNED` بدون citation معتبر همان run مجاز نیست؛ ID citation توسط server با allowlist retrieval validate می‌شود.

## Data/Lifecycle

- candidateها immutable و versioned هستند؛ انتخاب/approval به snapshot مشخص متصل است.
- artifact بخش ۵ فقط پس از approval انسانی و sync موفق companion وارد Campaign Knowledge می‌شود.
- هر تغییر Foundation Pack، Rule version یا artifact upstream، artifact وابسته را `STALE` می‌کند؛ ادامه فقط با re-evaluate/rebase صریح.
- companion canonical: `creative_strategy_<artifact>_vN.md/json` شامل content، source refs، approval actor/time، hash، model/prompt/rule version.
- sync با outbox/idempotency و stateهای `PENDING`، `READY`، `FAILED` انجام شود؛ silent failure ممنوع است.

## Do / Don't نسخهٔ پایهٔ بخش ۵

### Do

- هر artifact را به شواهد استراتژیکِ مرتبط متصل کن؛ همهٔ Components بخش ۳ یا همهٔ Itemهای بخش ۴ الزامِ پوشش برای هر artifact نیستند.
- Big Idea واحد را در همهٔ artifactها حفظ کن و تفاوت Theme، Narrative، Storytelling و Territory را در سطح نقش توضیح بده.
- پیام اصلی را بر پیام‌های پشتیبان مقدم کن و هر ادعای محصول/عملکرد را به RTB واقعی مقید کن.
- Territoryها را distinct و هم‌راستا با Big Idea بساز؛ اگر به Media Strategy مرتبط‌اند، فقط نباید Itemهای مرتبط آن را نقض کنند.
- در نبود evidence، محدودیت را صریح بگو و status ناکافی بده.

### Don't

- فرصت، positioning، persona، claim، KPI، budget یا واقعیت رسانه‌ای جدید اختراع نکن.
- slogan را Big Idea، فهرست ویژگی را Value Proposition یا Theme را Creative Territory معرفی نکن.
- برای پوشش همه‌چیز چند پیام اصلی رقیب نساز و یک artifact را بازنویسی artifact دیگر نکن.
- لحن/رفتار برند یا محدودیت‌های مصوب را با سلیقهٔ Agent override نکن.
- evidence gap را به ALIGNED، یا متن draft را به approved knowledge تبدیل نکن.

## Evaluator Rubric نسخهٔ پایهٔ بخش ۵

Evaluator فقط نقض‌های قابل مشاهده را گزارش می‌کند. برای هر criterion evidence را می‌سنجد و `UNKNOWN` را PASS نمی‌گیرد:

در cross-section check، Itemهای بخش ۴ فقط وقتی بررسی می‌شوند که artifact با آن‌ها ارتباط واقعی دارد. نبود رابطه، finding یا `INSUFFICIENT_EVIDENCE` نیست.

| معیار | سؤال کنترل |
|---|---|
| Strategic traceability | آیا artifact به شواهد Strategy/Media متصل است؟ |
| Conceptual distinction | آیا نقش artifact با پنج artifact دیگر متفاوت و غیرتکراری است؟ |
| Single-minded coherence | آیا همهٔ اجزا به یک Big Idea و Desired Response بازمی‌گردند؟ |
| Brand fit | آیا Brand Role، Value Proposition، Key Message و RTB را نقض نمی‌کند؟ |
| Audience fit | آیا مخاطب/Persona را بدون تعمیم یا اختراع لحاظ می‌کند؟ |
| Message discipline | آیا hierarchy روشن است و claim بدون RTB ندارد؟ |
| Media/execution fit | آیا Territory و Storytelling با نقش کانال‌ها و محدودیت‌های اجرا ناسازگار نیست؟ |
| Evidence sufficiency | آیا citation واقعی برای هر ادعای مهم وجود دارد؟ |

## Migration و سازگاری با وضعیت فعلی

کد فعلی هنوز keyهای حذف‌شده را در type، validation، Agent، PDF، action، schema و migrationهای bootstrap دارد. implementation باید ابتدا inventory دقیق آن‌ها را تهیه کند. فقط migration افزایشی و قابل rollback مجاز است. اگر UI فعلی هنوز key حذف‌شده را ارسال/نمایش می‌دهد، backend cutover نهایی انجام نشود؛ compatibility gate و هشدار لازم است تا patch UI جداگانه و هماهنگ شود.

## تست پذیرش اجباری

- هر شش key مجاز و چهار key حذف‌شده در validation/migration/API test شوند.
- test مرزبندی: Big Idea با Theme یا Territory تکراری نباشد؛ Narrative با Storytelling قاطی نشود.
- retrieval خالی، citation جعلی، rule نامرتبط، prompt injection، request بزرگ و concurrent edit.
- stale شدن پس از تغییر Foundation Pack/rules و retry outbox.
- approval فقط با evaluation معتبر؛ `INSUFFICIENT_EVIDENCE` با resolve دستی عبور نکند.
- regression دادهٔ legacy و عدم از دست‌رفتن provenance.

## Red Team — شرط توقف

اگر rule store نسخه‌دار نیست، citation واقعی validate نمی‌شود، یا UI/DB جاری برای keyهای قدیمی migration هماهنگ ندارد، implementation شروع نشود. خطر اصلی این بخش «تکرار مفهومی با نام‌های متفاوت» و «تأیید متن بدون شواهد» است؛ تست‌ها باید false approval را اندازه‌گیری کنند.
