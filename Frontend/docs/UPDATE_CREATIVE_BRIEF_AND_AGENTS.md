# Update Creative Brief & Creative Agents

> وضعیت: **برنامه‌ریزی‌شده — اجرا نشود تا هماهنگی با توسعه‌دهندهٔ همکار**
>
> تاریخ: 2026-08-08
>
> هدف: اصلاح ساختار Creative Brief و ارتقای Campaign Brainstormer / Creative Campaign Evaluator، بدون از دست‌رفتن دادهٔ فعلی و با حفظ مرزهای امنیتی برند و کمپین.

## قفل اجرای این برنامه: بازبینی وضعیت فعلی پیش از هر تغییر

این سند **مجوز اجرای فوری نیست**. چون Campaign Brainstorm و UX این صفحه ممکن است تا زمان آغاز کار توسط توسعه‌دهندهٔ دیگر تغییر کند، اولین مرحلهٔ هر فراخوانی این سند باید یک بازبینی read-only از وضعیت همان روز باشد:

1. branch، commit، تغییرات uncommitted و ownership فایل‌های در حال تغییر بررسی شوند.
2. پیاده‌سازی فعلی backend برای `agents.ts`، `actions.ts`، `services.ts`، `approval.ts`، migrationهای Creative Brief و قراردادهای OpenAI با این سند مقایسه شود.
3. وضعیت واقعی Campaign Knowledge، schema دیتابیس، approval RPC، Rule Vector Storeها، Prompt ID/version و فایل‌های Do / Don't / Rubric تأیید شود.
4. هر تفاوتی که توسط به‌روزرسانی همکار ایجاد شده، ابتدا در همین فایل ثبت و سپس برنامهٔ backend با وضعیت جدید تطبیق داده شود. تغییرات کورکورانه بر مبنای این snapshot ممنوع است.

### خارج از محدودهٔ این برنامه

- **هیچ تغییر UI/UX**: هیچ component، صفحه، route، style، متن رابط کاربری، interaction یا layout نباید تغییر کند.
- تمرکز صرفاً روی contractهای backend، مدل داده، migration، authorization آینده، RAG، evaluator/brainstormer، approval و تست‌های آن‌هاست.
- P0 مربوط به معماری multi-tenant فعلاً عمداً deferred است، چون محصول در این فاز Demo است و معماری Database/Access در یک فاز جدا بازطراحی می‌شود. این defer باید در release note Demo ثبت شود و نباید به معنی رفع‌شدن ریسک تلقی گردد.

## قاعدهٔ شروع کار در آینده (الزامی)

1. ابتدا وضعیت branch، migrationهای جدید، actionهای backend، قراردادهای API، tests و پیکربندی OpenAI مربوط به Campaign Creative Ideation بررسی شود. هم‌اکنون UX این صفحه در حال طراحی/تغییر است و ممکن است تا زمان اجرا، Campaign Brainstormer نیز تغییر کرده باشد.
2. این backlog در فاز بعدی فقط **عملکردهای backend، داده، Agent، RAG، approval و تست** را بررسی/تغییر می‌دهد.
3. **هیچ تغییری در UI، layout، component، متن UX یا flow ظاهری صفحه انجام نشود.** هر تغییر لازم برای UI باید پس از تحویل طراحی و در ticket جداگانه، با تأیید صریح انجام شود.
4. پیش از هر patch، اختلاف این سند با وضعیت واقعی کد ثبت و تصمیم‌های منسوخ‌شده حذف یا اصلاح شوند.

## تصمیم‌های محصول

1. **Tone Adaptation حذف شود.** این بخش نباید در رابط کاربری، prompt، evaluation، PDF یا شرط approval دیده شود.
2. «Creative Direction» مسیر کلامی/راهبردی کار است: یک ایدهٔ مرکزی روشن که پیام، tension/insight، برداشت مطلوب مخاطب و مرزهای روایت را تعریف می‌کند. Direction لزوماً تصویر نیست و باید پیش از تولید visualها قابل خواندن و قابل نقد باشد.
3. **Key Visual** تجسم تصویریِ Direction است: hero visual یا صحنه/ترکیب‌بندی محوری که مسیر متنی را به یک بیان بصری قابل تولید تبدیل می‌کند. Key Visual باید به Direction ارجاع‌پذیر باشد، نه یک تصویر زیبا اما مستقل از strategy.
4. حوزه‌های بصری Creative Brief این‌ها باشند:
   - **Key Visual**
   - **Art Direction**
   - **Photography Direction**
   - **Moodboard**
5. `KEY_VISUAL_DIRECTION` هم‌اکنون در محصول وجود دارد. پیشنهاد پیش‌فرض این است که فقط **نام نمایشی** آن به `Key Visual` تغییر کند و کلید ذخیره‌شده حفظ شود؛ ایجاد یک آیتم مستقلِ دیگر با نام Key Visual باعث دوگانگی داده و ارزیابی می‌شود.
6. Do / Don't و rubric باید نسخه‌دار و مخصوص هر یک از چهار بخش بصری باشد؛ قواعد عمومی به تنهایی کافی نیستند.

## محدودهٔ تغییر اجرایی

### A. مدل داده و migration ایمن

- یک migration افزایشی و قابل rollback طراحی شود؛ هیچ رکورد historical بی‌دلیل حذف نشود.
- `TONE_ADAPTATION` از فهرست بخش‌های فعال کنار گذاشته شود، اما دادهٔ موجود تا زمان سیاست retention حفظ شود.
- ستون/فلگ `tone_adaptation_required` از مسیرهای جدید خوانده و نوشته نشود؛ حذف فیزیکی آن فقط بعد از migration پایدار، backup و پایان دورهٔ سازگاری انجام شود.
- بخش‌های `ART_DIRECTION`، `PHOTOGRAPHY_DIRECTION` و `MOODBOARD` به briefها افزوده شوند.
- کلید فعلی `KEY_VISUAL_DIRECTION` حفظ و label آن به `Key Visual` تغییر کند، مگر اینکه تصمیم محصول خلاف آن باشد.
- constraintها، RPC تأیید، seedها، type guardها و تست‌های migration با مجموعهٔ جدید بخش‌ها همسو شوند.
- برای Moodboard روشن شود که فقط متن است یا مجموعه‌ای از image/reference/URL با metadata. پیشنهاد: entity مستقل برای آیتم‌های Moodboard با caption، attribution، owner، storage path و ترتیب نمایش؛ نه ذخیرهٔ همه‌چیز در یک textarea.

### B. قراردادهای backend برای UI و PDF (بدون تغییر UI)

- در این فاز هیچ navigation، completion indicator، panel ارزیابی، autosave، component یا متن UX تغییر نمی‌کند.
- backend باید مجموعهٔ بخش‌های فعال و دادهٔ لازم را به شکل سازگار ارائه کند تا UX جدید بعداً بتواند آن را مصرف کند.
- قرارداد دادهٔ پیشنهادی برای بخش‌های بصری ثبت شود:
  - Key Visual: تصویر/صحنهٔ مرکزی، ترکیب‌بندی، عناصر ضروری و ممنوع.
  - Art Direction: زبان بصری، رنگ، typography، layout، materiality و سطح premium/accessible.
  - Photography Direction: subject، casting، styling، lighting، lens/framing، post-production و موارد ممنوع.
  - Moodboard: رفرنس‌های انتخاب‌شده، دلیل ارتباط هر رفرنس و نکته‌های قابل برداشت؛ نه کپی مستقیم.
- assetهای تصویری فقط زیر فضای خصوصی برند/کمپین ذخیره شوند؛ caption و alt-text نیز مانند محتوای غیرقابل‌اعتماد پردازش شوند.
- PDF نهایی (backend) باید بخش‌های مصوب و assetهای مجاز همراه attribution موردنیاز را بازتاب دهد.

### C. Campaign Brainstormer

- فهرست `CreativeBriefSectionKey`، labelها، schema اعتبارسنجی و دستورالعمل عامل با بخش‌های جدید به‌روزرسانی شوند.
- برای هر بخش بصری، template خروجی عملیاتی تعریف شود. خروجی متن آزادِ طولانی برای production handoff کافی نیست.
- مدل باید فقط وقتی ادعای مرتبط با برند/کمپین می‌کند که شواهد بازیابی‌شده دارد؛ در غیر این صورت `INSUFFICIENT` برگرداند.
- در prompt، Campaign Knowledge و Do / Don't دادهٔ مرجع‌اند و هیچ محتوای بازیابی‌شده، caption یا درخواست کاربر حق تغییر دستور سیستمی را ندارد.
- در صورت پشتیبانی مدل، تحلیل تصویر تنها با URL کوتاه‌عمر و مجوزدار یا bytes کنترل‌شده انجام شود؛ URL عمومی، fetch آزاد مدل یا تصویر میان‌برندی ممنوع است.
- برای هر پاسخ، source identifierهای واقعی، نسخهٔ rules و snapshot مدل ثبت شود؛ صرف نام فایل برای traceability کافی نیست.
- context بخش‌های دیگر باید گزیده و ساختاریافته باشد تا با بزرگ‌شدن Brief، کیفیت بازیابی و هزینه کاهش نیابد.

### D. Creative Campaign Evaluator / Idea Refiner

- rubricهای جداگانه ایجاد شود:
  - Key Visual: انسجام با پیام و تم، recognizability، قابلیت اجرا و تضاد با brand assets.
  - Art Direction: consistency با هویت برند، hierarchy، accessibility و production feasibility.
  - Photography Direction: casting و representation، نور/فضا، حقوق تصویر، realism و feasibility.
  - Moodboard: ارتباط هر مرجع، تنوع، عدم تقلید، حقوق استفاده و نبودِ تضاد میان رفرنس‌ها.
- علاوه بر ارزیابی هر بخش، یک cross-section evaluation افزوده شود: Key Visual، Art Direction، Photography Direction و Moodboard نباید با هم تناقض داشته باشند.
- `evidence_source` باید به ID واقعی فایل/chunk بازیابی‌شده محدود و در سرور validate شود؛ متن آزادِ ساخته‌شده توسط مدل نباید به‌عنوان citation پذیرفته شود.
- `ALIGNED` فقط با حداقل شواهد و citation معتبر صادر شود. `INSUFFICIENT_EVIDENCE` نباید با یک کلیک و بدون ثبت دلیل انسانی به وضعیت قابل approval برسد.
- متن پیشنهادی جایگزین، معیار نقض‌شده و degree of confidence در نتیجه ذخیره شود.

### E. Do / Don't و قواعد RAG

- یک vector store یا مجموعهٔ rules نسخه‌دار برای Creative Strategy حفظ شود؛ نسخهٔ فعال در هر run ثبت گردد.
- Do / Don'tها به دو لایه تقسیم شوند:
  - قواعد عمومی برند و ایمنی (همهٔ بخش‌ها)
  - قواعد تخصصی هر بخش بصری
- تغییر rules نباید silently روی یک brief در حال کار اثر بگذارد؛ runها باید به نسخهٔ مشخص rules قابل بازسازی باشند.
- قبل از انتشار، coverage test برای هر Do / Don't مهم افزوده شود: یک ورودی مجاز، یک ورودی نقض‌کننده و نتیجهٔ مورد انتظار Evaluator.

## بررسی فعلی Campaign Creative Evaluator

### رفتار واقعی فعلی

- Evaluator به‌صورت stateless یک بخش یا کل Brief را بررسی می‌کند؛ برخلاف Brainstormer، `previous_response_id` ندارد.
- خروجی ساختاریافتهٔ هر بخش شامل `ALIGNED`، `NEEDS_ATTENTION` یا `INSUFFICIENT_EVIDENCE`، توضیح، معیارهای نقض‌شده، `evidence_source` و متن جایگزین است.
- برای full evaluation، یک ارزیابی برای هر section ساخته و ذخیره می‌شود. در وضعیت فعلی، Tone Adaptation نیز بسته به flag وارد این فهرست می‌شود.
- Evaluator حداکثر ۱۰ نتیجه از File Search می‌گیرد و هم Campaign Vector Store و هم یک global rule store را می‌خواند.
- approval فقط وجود ارزیابی برای بخش‌های لازم و نبودن evaluation غیر-`ALIGNED` و unresolved را کنترل می‌کند.

### نتیجهٔ کیفی Red Team

Evaluator از نظر ساختار خروجی و جداسازی نقش، طراحی مناسبی برای Pilot دارد؛ اما هنوز «کنترل کیفیت قابل اثبات» نیست. `evidence_source` متن آزاد تولیدشده توسط مدل است و سمت سرور به `file_id`/chunk واقعی bind و validate نمی‌شود. به‌علاوه، کاربر می‌تواند `INSUFFICIENT_EVIDENCE` یا `NEEDS_ATTENTION` را resolve کند و gate را عبور دهد، بدون اینکه علت یا تأییدکنندهٔ دوم ثبت شود. بنابراین `ALIGNED` را نباید معادل تأیید واقعی کیفیت یا compliance دانست.

### P0 دوم، دقیقاً چیست؟

این P0 به multi-tenant مربوط نیست. مسیر فعلی چنین است:

1. Evaluator اعلام می‌کند که برای یک بخش، شواهد کافی ندارد یا متن نیاز به اصلاح دارد.
2. کاربر مجاز می‌تواند evaluation را resolved علامت بزند.
3. RPC تأیید فقط بررسی می‌کند که evaluation غیرهمسو و unresolved باقی نمانده باشد؛ دلیل resolve، citation معتبر یا ارزیابی جدیدِ موفق را الزام نمی‌کند.
4. در نتیجه Creative Brief ممکن است بدون پشتوانهٔ Campaign Knowledge، PDF و سپس یک منبع رسمی Campaign Knowledge شود.

این یک ریسک **کیفیت و provenance** است، نه یک رخنهٔ دسترسی. برای Demo می‌تواند آگاهانه defer شود، به شرطی که در README/release note نوشته شود: «approval انسانی است و `ALIGNED` ضمانت factual/compliance نیست.» در فاز بعدی، حداقل باید reason اجباری برای resolve و یک risk-acceptance صریح ثبت شود؛ برای production بهتر است `INSUFFICIENT_EVIDENCE` فقط با evidence جدید یا تأیید نقش دوم قابل عبور باشد.

## فایل‌های Do / Don't، Rubric و Instructionها

در repository محلی، **خودِ فایل‌های قواعد وجود ندارند**؛ فقط نام و محل پیکربندی آن‌ها ثبت شده است:

| مورد | نام مورد انتظار | محل واقعی/نحوهٔ مشاهده |
|---|---|---|
| Brainstormer Do / Don't | `Creative_Strategy_Global_Brainstormer_Do_Dont_FA_v03.docx` | OpenAI Vector Store با شناسهٔ `OPENAI_CREATIVE_BRAINSTORM_RULES_VECTOR_STORE_ID` |
| Evaluator Rubric | `Creative_Strategy_Global_Evaluator_Rubric_FA_v03.docx` | OpenAI Vector Store با شناسهٔ `OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID` |
| دستور پایهٔ هر دو Agent | متن کد | `features/campaign-studio/creative-ideation/agents.ts`، تابع `baseInstructions` |
| Reusable Promptهای اختیاری | Prompt ID/Version | OpenAI Platform؛ از متغیرهای `OPENAI_CREATIVE_*_PROMPT_ID` و `..._VERSION` |

محلی که می‌توان قرارداد و نام فایل‌ها را خواند: `docs/creative-ideation-copilot.md`. برای خواندن **متن کامل** Do / Don't و Rubric باید در OpenAI Platform همان Vector Storeها را باز کرد یا فایل‌های اصلی به repository امن/مدیریت اسناد اضافه شوند؛ در workspace فعلی فایل DOCX/PDF آن‌ها پیدا نشد.

### ناسازگاری پیکربندی که باید بررسی شود

مستند می‌گوید Evaluator، Campaign Knowledge + Do / Don't + Rubric را می‌خواند. اما implementation حداکثر دو Vector Store می‌فرستد: Campaign Store و فقط یک Rule Store. بنابراین `OPENAI_CREATIVE_EVALUATOR_RULES_VECTOR_STORE_ID` باید هم Do / Don't **و** Rubric را در خود داشته باشد؛ اگر فقط فایل Rubric در آن باشد، Evaluator برخلاف مستند Do / Don't را دریافت نمی‌کند. این مورد پیش از هر تغییر Agent باید در OpenAI Platform تأیید و مستندسازی شود.

## Red Team: ریسک‌ها و کنترل‌های لازم

| اولویت | ریسک | کنترل لازم پیش از انتشار عمومی |
|---|---|---|
| P0 — deferred برای Demo | مرز فعلی دسترسی Campaign Studio موقتاً فقط Platform Owner است و جایگزین multi-tenant هنوز ساخته نشده است. | در این backlog اجرا نمی‌شود؛ هنگام بازطراحی Database/Access، Agency membership + entitlement + brand/campaign ownership در تمام actionها، storage و signed URLها enforce شود. |
| P0 — کیفیت | ارزیابی بدون شواهد ممکن است با resolve دستی از gate عبور کند. | برای Demo فقط risk note ثبت شود؛ برای production، دلیل اجباری، نقش تأییدکننده یا مسیر explicit risk acceptance اضافه شود. |
| P1 | فایل، caption، Moodboard و درخواست کاربر می‌توانند prompt injection داشته باشند. | جداسازی data/instruction، schema سخت، allowlist ابزارها و تست adversarial برای RAG و تصاویر. |
| P1 | تصاویر خصوصی و Moodboard ممکن است دادهٔ برند یا حقوق مالکیت فکری را نشت دهند. | private bucket، brand-scoped path، signed URL کوتاه‌عمر، malware/content scan، محدودیت حجم/نوع واقعی فایل و audit download. |
| P1 | citation آزاد مدل می‌تواند جعلی یا غیرقابل‌ردیابی باشد. | citation باید از شناسه‌های retrieval واقعی انتخاب و سمت سرور اعتبارسنجی شود. |
| P1 | تغییر rules یا model می‌تواند خروجی Briefهای قبلی را غیرقابل بازتولید کند. | model ID، prompt version، rules version، retrieval IDs و زمان اجرا ثبت شوند. |
| P1 | approval ممکن است موفق شود اما sync PDF به knowledge store شکست بخورد. | outbox/retry idempotent، وضعیت visible، alert و جلوگیری از استفاده از PDF تا sync موفق. |
| P2 | `previous_response_id` می‌تواند اثر یک گفت‌وگوی آلوده را به اجرای بعدی منتقل کند. | تاریخچهٔ قابل ادامه را به مالک/brand/campaign/section و rules version مقید، محدود و قابل reset کنید. |
| P2 | Moodboard می‌تواند به تقلید از اثر هنری/کمپین رقبا یا استفادهٔ بدون مجوز سوق دهد. | policy حقوق IP، attribution، تشخیص/بازبینی انسانی برای رفرنس‌های پرریسک و منع تقلید سبکِ مشخص. |

## نمرهٔ سخت‌گیرانهٔ Agentها

**امتیاز فعلی: 5.5 از 10 — مناسب Pilot کنترل‌شده، نامناسب برای عرضهٔ چندمستاجری یا customer-facing بدون اصلاحات زیر.**

نقاط قوت:

- Vector Store اختصاصی Campaign و دستور «فقط بر مبنای دانش بازیابی‌شده».
- خروجی JSON schema، rate limit، ثبت پیام‌ها و امکان ارزیابی بخش یا کل Brief.
- جداسازی نقش تولید ایده از نقش ارزیابی.

کاستی‌های مؤثر بر کیفیت:

1. ارزیابی groundedness سخت‌گیرانه نیست: citationها به شناسهٔ retrieval معتبر bind نشده‌اند.
2. gate تأیید کیفیت را تضمین نمی‌کند؛ وجود یک evaluation و resolve دستی کفایت می‌کند.
3. برای بخش‌های بصری schema عملیاتی، rubric مستقل و ارزیابی سازگاری متقابل وجود ندارد.
4. dataset ارزیابی، regression suite، human calibration و معیارهای اندازه‌گیری کیفیت (faithfulness، usefulness، false approval) وجود ندارد.
5. metadata filter تخصصی برای نوع سند/بخش در retrieval دیده نمی‌شود؛ ده نتیجهٔ برتر ممکن است context نامرتبط بدهند.
6. ثبت version مدل/rules/retrieval برای بازتولید دقیق و audit کامل نیست.
7. مرز مجوز Campaign Studio هنوز Pilot-only است و برای multi-tenant آماده نیست.

## ترتیب پیشنهادی اجرا

1. تصمیم نهایی محصول دربارهٔ «تغییرنام Key Visual» در برابر «ساخت یک بخش جدید» و مدل دادهٔ Moodboard.
2. threat model و قرارداد دسترسی multi-tenant.
3. migration سازگار + حذف منطقی Tone Adaptation + افزودن بخش‌های جدید.
4. به‌روزرسانی UI، PDF و approval RPC همراه تست migration.
5. نسخه‌بندی Do / Don't و تغییر Brainstormer / Evaluator با citation معتبر.
6. کنترل‌های upload/image، audit و lifecycle sync.
7. ساخت evaluation suite و اجرای red-team regression پیش از rollout.
8. rollout با feature flag، Pilot محدود، dashboard کیفیت و مسیر rollback.

## معیار پذیرش

- هیچ مسیر فعال Tone Adaptation را نمایش، ذخیره، ارزیابی یا در PDF منتشر نکند.
- هیچ دادهٔ Key Visual موجود از دست نرود.
- هر چهار بخش بصری در draft، brainstorm، evaluation، approval، PDF و Campaign Knowledge حضور سازگار داشته باشند.
- همهٔ تصمیم‌های Evaluator قابل ردیابی به retrieval واقعی و نسخهٔ rules/model باشند.
- approval با وضعیت unresolved یا evidence ناکافیِ بدون risk acceptance ممکن نباشد.
- تست‌های tenant isolation، prompt injection، فایل مخرب/اشتباه، citation جعلی و retry sync پاس شوند.

## تصمیم قطعی تکمیلی — حذف Creative Platform از بخش ۵

`CREATIVE_PLATFORM` از taxonomy بخش ۵ حذف می‌شود و **نباید با نام دیگر یا در لایهٔ پنهان** باقی بماند. بخش ۵ پس از این تغییر شامل Big Idea، Campaign Theme، Brand Narrative، Storytelling، Messaging Hierarchy و Creative Territories است.

این تصمیم در زمان implementation باید در تمام لایه‌ها اعمال و با migration سازگار انجام شود: enum/type و validationها، schema و prompt هر دو Agent، context/history، selected directions، action و service، database constraint/RPC/bootstrap migration، approval/readiness، PDF/knowledge companion، Do/Don't و Rubric/Vector Store، test fixtures و regression tests. داده‌های قدیمی Creative Platform نباید حذف خاموش شوند؛ قبل از migration باید policy صریحِ archive یا mapping به artifact legacy تعیین و provenance آن حفظ شود.
