# قرارداد داده و چرخه بهبود Agent و Evaluator

Status: Proposed Architecture
Owner: Bextudio Platform
Initial scope: Campaign Studio, Creative Ideation Copilot, Creative Evaluator
Last updated: 2026-08-15

## 1. هدف سند

این سند قرارداد پیشنهادی Bextudio برای جمع‌آوری، نگهداری و استفاده ایمن از
داده‌های تعامل انسان و AI را تعریف می‌کند. هدف، ساخت یک چرخه بهبود قابل‌اندازه‌گیری
برای Agentها و Evaluatorها است؛ بدون اینکه داده خام Production به‌صورت خودکار
باعث تغییر رفتار Agent یا آموزش Model شود.

این سند مبنای آینده برای موارد زیر است:

- بهبود Prompt و Rule؛
- ساخت Offline Eval Dataset؛
- اندازه‌گیری کیفیت Agent و Evaluator؛
- اجرای آزمایش‌های کنترل‌شده؛
- تصمیم‌گیری درباره Fine-tuning؛
- مدیریت Consent، Retention، حذف و Tenant Isolation.

این سند Migration یا مجوز اجرای SQL نیست و هیچ تغییر Production را تأیید
نمی‌کند.

## 2. اصل بنیادی

ذخیره Prompt و Response در Supabase به‌تنهایی Agent را آموزش نمی‌دهد. یادگیری
محصولی فقط از یک فرایند صریح و کنترل‌شده حاصل می‌شود:

```text
Production interaction
  -> immutable lineage and human outcome
  -> privacy and consent filtering
  -> curated dataset version
  -> offline evaluation
  -> reviewed prompt/rule/model candidate
  -> staging or shadow validation
  -> explicit human release approval
```

Online learning مستقیم از رفتار کاربر مجاز نیست. هیچ رویداد Production نباید
خودکار Prompt، Rule، Knowledge، Model یا Production configuration را تغییر دهد.

## 3. اهداف و موارد خارج از محدوده

### 3.1 اهداف

- اتصال هر خروجی AI به ورودی دقیق، Knowledge snapshot، Prompt، Rule و Model؛
- تشخیص اینکه خروجی Save، Edit، Approve، Reject یا Replace شده است؛
- اندازه‌گیری فاصله خروجی Copilot با نسخه نهایی مورد تأیید انسان؛
- ساخت مجموعه داده تکرارپذیر و versioned؛
- بهبود Evaluator با Human agreement و evidence quality؛
- حفظ حقوق مشتری و جلوگیری از نشت داده بین Tenantها؛
- نگهداری تاریخچه لازم برای Audit بدون رشد نامحدود دیتابیس عملیاتی.

### 3.2 خارج از محدوده

- آموزش خودکار Model از هر Conversation؛
- استفاده بین‌مشتری از داده بدون Opt-in صریح؛
- قرار دادن Conversation خام داخل Campaign Brain؛
- استفاده از نتیجه Evaluator به‌عنوان Ground Truth نهایی؛
- انتشار خودکار Prompt یا Model بر اساس metricهای Production؛
- نگهداری دائمی همه Promptها و Responseها در دیتابیس عملیاتی.

## 4. وضعیت فعلی Repository

زیرساخت فعلی بخش مهمی از Provenance را دارد، اما هنوز یک Improvement Pipeline
کامل نیست.

### 4.1 داده‌های موجود

| منبع | داده فعلی | کاربرد ممکن |
| --- | --- | --- |
| `campaign_creative_messages` | USER/ASSISTANT content، source refs، زمان و archive state | Conversation history و اتصال پاسخ به Direction |
| `campaign_creative_agent_runs` | agent kind، Model، Prompt، Rule، Brain build، vector stores، evidence، hashes و provider response | بازسازی ورودی و اجرای دقیق Agent |
| `campaign_creative_directions` | محتوای Direction، origin، `source_message_id` و approval state | اتصال Suggestion به خروجی نهایی انسان |
| `campaign_creative_evaluations` | status، explanation، evidence و recommendations | سنجش کیفیت Evaluator |
| Creative Foundation snapshots | نسخه و Knowledge dependency | جلوگیری از مقایسه داده‌های stale با داده جاری |

Agent run فعلی provider، Model، Prompt version، Rule version، content hash و
Campaign Knowledge identity را ثبت می‌کند. Direction ساخته‌شده از Copilot نیز با
`source_message_id` به پیام Assistant متصل است.

### 4.2 رفتار فعلی Conversation History

- هر اجرای معمول Brainstormer دو Message ذخیره می‌کند: USER و ASSISTANT.
- Loader تمام Messageهای `non-archived` را بدون pagination می‌خواند.
- UI آخرین پاسخ Assistant را به‌عنوان `Suggested direction` جدا می‌کند و بقیه
  Messageها را در `Conversation history` نمایش می‌دهد.
- Stale شدن Campaign Knowledge می‌تواند Messageها و Evaluationهای قبلی را
  logical archive کند.
- Archive فعلی به معنی حذف فیزیکی یا انتقال به cold storage نیست.

### 4.3 شکاف‌های فعلی

- Outcome event صریح برای Save/Edit/Approve/Reject/Replace وجود ندارد؛
- تاریخچه immutable از تمام نسخه‌های Direction تضمین نشده است؛
- Diff استاندارد میان Suggestion و نسخه نهایی انسان تولید نمی‌شود؛
- Consent scope برای استفاده در Product Improvement یا Model Training تعریف
  نشده است؛
- Retention و purge policy کامل وجود ندارد؛
- Dataset Builder، Dataset Manifest و Eval Harness versioned وجود ندارد؛
- UI pagination برای Conversation History وجود ندارد؛
- Human disagreement با Evaluator به‌صورت ساختاریافته ثبت نمی‌شود.

## 5. واژگان و مرزهای Authority

### 5.1 واژگان

- **Suggestion:** خروجی Assistant که هنوز Save یا Approve نشده است.
- **Saved Direction:** Direction ذخیره‌شده برای ادامه کار؛ به معنی تأیید نیست.
- **Approved Direction:** تنها Direction نهایی مورد تأیید انسان در هر Section.
- **Outcome Event:** رویداد immutable که رفتار انسان نسبت به یک خروجی را ثبت
  می‌کند.
- **Training Example:** نمونه curated، مجاز و versioned که از lineage کامل ساخته
  شده است.
- **Eval Example:** نمونه frozen برای سنجش Candidateها؛ نباید در بهینه‌سازی همان
  Candidate استفاده شود.
- **Evaluator Result:** قضاوت AI؛ نه Approval و نه Ground Truth انسانی.

### 5.2 Authority

- انسان تنها مرجع Save، Edit، Approve، Replace و Release است.
- Agent فقط Suggestion تولید می‌کند.
- Evaluator فقط ارزیابی می‌کند و حق rewrite، approve، publish یا mutate ندارد.
- Dataset Builder فقط داده مجاز را استخراج می‌کند و حق تغییر Production artifact
  را ندارد.
- Release pipeline فقط پس از Human approval می‌تواند Candidate را Production
  کند.

## 6. چرخه کامل داده

```text
User request
  -> Agent run with exact dependency hashes
  -> Assistant message
  -> optional Save
  -> zero or more human edits
  -> Evaluation(s)
  -> Approve / Reject / Replace / Abandon
  -> append-only outcome events
  -> privacy and consent filter
  -> normalized example
  -> immutable dataset export
  -> offline eval and experiment
  -> reviewed release decision
```

یک مثال فقط زمانی برای بهبود قابل‌استفاده است که Input، Output، Outcome و
Dependencyها قابل‌بازسازی باشند. Example بدون lineage کامل باید
`INELIGIBLE_INCOMPLETE_LINEAGE` شود، نه اینکه با حدس تکمیل شود.

## 7. قرارداد Outcome Event

### 7.1 Eventهای پایه

```text
GENERATED
SAVED
EDIT_STARTED
EDITED
EVALUATED
APPROVED
APPROVAL_REMOVED
REJECTED
REPLACED
ARCHIVED
DELETED
```

رویدادهای Derived مانند `HIGH_EDIT_DISTANCE` باید در pipeline محاسبه شوند و
جایگزین event انسانی نشوند.

### 7.2 جدول پیشنهادی

نام پیشنهادی: `campaign_ai_outcome_events`

| Field | Contract |
| --- | --- |
| `id` | UUID، primary key |
| `campaign_pilot_id` | Tenant-scoped campaign |
| `creative_brief_id` | Scope فرایند Creative Foundation |
| `section_key` | Section مرتبط، nullable فقط در eventهای campaign-level |
| `agent_kind` | Agent یا Evaluator مسئول خروجی |
| `agent_run_id` | اجرای دقیق AI، در صورت وجود |
| `message_id` | USER/ASSISTANT message مرتبط |
| `direction_id` | logical Direction مرتبط |
| `direction_version_id` | نسخه دقیق Direction |
| `event_type` | یکی از eventهای allowlisted |
| `actor_profile_id` | انسان مسئول؛ null فقط برای system event مجاز |
| `metadata` | JSON محدود و schema-versioned؛ بدون secret |
| `created_at` | server timestamp |

قواعد:

- Append-only؛ update و delete مستقیم مجاز نیست؛
- event باید در همان transaction تغییر authoritative ثبت شود؛
- `service_role` فقط از server action محدودشده event می‌سازد؛
- `anon` و `authenticated` هیچ write مستقیمی ندارند؛
- RLS و FORCE RLS الزامی است؛
- metadata نباید key، token، raw provider payload یا داده خارج از scope داشته
  باشد.

## 8. قرارداد Versioning برای Direction

برای محاسبه دقیق Human edit، نسخه mutable فعلی کافی نیست. مدل پیشنهادی یک
logical Direction و چند نسخه immutable است.

نام پیشنهادی: `campaign_creative_direction_versions`

| Field | Contract |
| --- | --- |
| `id` | UUID نسخه |
| `direction_id` | logical Direction |
| `version_number` | افزایش یکنواخت در هر Direction |
| `parent_version_id` | نسخه مبنا برای Diff |
| `title` / `content` | محتوای immutable |
| `content_hash` | hash server-authoritative از محتوای canonical |
| `source_message_id` | Suggestion مبنا در صورت وجود |
| `change_origin` | `COPILOT`, `USER`, `SYSTEM_IMPORT` |
| `created_by` / `created_at` | Actor و server timestamp |

قواعد:

- update محتوای نسخه ممنوع؛ Edit همیشه نسخه جدید می‌سازد؛
- Approval به `direction_version_id` دقیق متصل می‌شود؛
- Evaluation به همان version ID و content hash متصل می‌شود؛
- نسخه قبلی حذف یا بازنویسی نمی‌شود؛
- rollback با انتخاب نسخه قبلی و ساخت event جدید انجام می‌شود؛
- Source Message و Agent Run مبنا باید قابل اعتبارسنجی server-side باشند.

نسخه کامل intermediate برای Audit مفید است، اما Dataset Builder معمولاً از
Copilot source version و آخرین Approved human version استفاده می‌کند.

## 9. قرارداد Example برای Eval و Improvement

Schema پیشنهادی:

```ts
type ImprovementOutcome =
  | "SAVED"
  | "APPROVED_UNCHANGED"
  | "APPROVED_EDITED"
  | "REJECTED"
  | "REPLACED"
  | "ABANDONED";

interface CampaignAgentImprovementExampleV1 {
  schemaVersion: "campaign-agent-example-v1";
  exampleId: string;
  tenantScopeId: string;
  consentScope: "TENANT_ONLY" | "GLOBAL_OPT_IN";
  campaignIdHash: string;
  brandIdHash: string;
  sectionKey: string;

  input: {
    userRequest: string;
    languageCode: string;
    campaignKnowledgeSnapshotId: string;
    campaignKnowledgeSnapshotHash: string;
    directionInputId: string | null;
    directionInputHash: string | null;
  };

  execution: {
    agentKind: string;
    provider: string;
    model: string;
    promptId: string;
    promptVersion: string;
    ruleVersion: string;
    ruleContentHash: string;
    agentRunId: string;
  };

  output: {
    assistantMessageId: string;
    suggestion: string;
    evidenceStatus: "SUFFICIENT" | "INSUFFICIENT";
    evidenceRefs: Array<{ sourceId: string; sourceHash?: string }>;
  };

  humanOutcome: {
    outcome: ImprovementOutcome;
    approvedDirectionVersionId: string | null;
    finalContent: string | null;
    finalContentHash: string | null;
    editMetrics: EditMetrics | null;
    occurredAt: string;
  };

  evaluator: {
    evaluationId: string | null;
    status: "ALIGNED" | "NEEDS_ATTENTION" | "INSUFFICIENT_EVIDENCE" | null;
    ruleVersion: string | null;
    evidenceValidated: boolean | null;
  };
}
```

`tenantScopeId` و hashهای Campaign/Brand برای isolation هستند؛ pseudonymization
به معنی مجوز استفاده بین Tenantها نیست.

## 10. Edit Metrics

هیچ metric منفردی کیفیت را اثبات نمی‌کند. مجموعه پیشنهادی:

```ts
interface EditMetrics {
  characterEditRatio: number;
  tokenEditRatio: number;
  semanticSimilarity: number | null;
  titleChanged: boolean;
  languageChanged: boolean;
  humanAddedTokenCount: number;
  humanRemovedTokenCount: number;
}
```

تفسیر:

- Approval بدون تغییر، سیگنال مثبت قوی است؛
- Approval با Edit کم، سیگنال مفید اما ضعیف‌تر است؛
- Edit زیاد لزوماً به معنی خروجی بد نیست؛ ممکن است Brief یا سلیقه تغییر کرده
  باشد؛
- Reject یا Replace بدون reason فقط یک سیگنال ناقص است؛
- Similarity باید درون همان زبان و با Model/version ثبت‌شده محاسبه شود؛
- محتوای Human-edited نباید بدون Consent وارد dataset global شود.

## 11. Metricهای Agent

Metricها باید بر اساس Section، زبان، Tenant scope، Prompt version، Rule version
و Model قابل تفکیک باشند.

### 11.1 Funnel

- `save_rate = saved suggestions / eligible suggestions`
- `approval_rate = approved suggestions / eligible suggestions`
- `approval_after_save_rate = approved saved directions / saved directions`
- `replacement_rate = replaced approved directions / approvals`
- `abandonment_rate = suggestions with no outcome inside observation window`
- median time from Generate to Save؛
- median time from Generate to Approve.

### 11.2 Quality proxies

- median token edit ratio پیش از Approval؛
- درصد `APPROVED_UNCHANGED`؛
- evidence sufficiency rate؛
- citation validation pass rate؛
- retry rate و provider failure rate؛
- rate limit و parse failure rate؛
- stale-output rate بعد از تغییر Knowledge.

این metricها Product signals هستند، نه حقیقت مطلق. مقایسه باید cohort-aware
باشد و تغییر mix کمپین‌ها یا زبان‌ها را کنترل کند.

## 12. Metricهای Evaluator

Evaluator نباید با خروجی خودش آموزش یا ارزیابی شود. Human outcome و review
مستقل لازم است.

### 12.1 Agreement signals

- `ALIGNED` و سپس `APPROVED_UNCHANGED`: agreement مثبت؛
- `ALIGNED` و سپس Edit سنگین/Reject: احتمال false positive؛
- `NEEDS_ATTENTION` و سپس Approval بدون تغییر: احتمال false negative؛
- `INSUFFICIENT_EVIDENCE` با evidence معتبر موجود: retrieval یا rubric gap؛
- citation ref نامعتبر: failure امنیتی/قراردادی، نه صرفاً quality issue؛
- نتیجه متفاوت روی input hash یکسان: stability issue.

### 12.2 Human adjudication

برای Eval Setهای مهم، Reviewer مستقل باید یکی از این برچسب‌ها را ثبت کند:

```text
AGREE
PARTIALLY_AGREE
DISAGREE
UNDETERMINED
```

در صورت disagreement، reason code پیشنهاد می‌شود:

```text
MISSED_STRATEGIC_CONSTRAINT
UNSUPPORTED_CLAIM
INVALID_EVIDENCE
OVERLY_STRICT
OVERLY_PERMISSIVE
STALE_KNOWLEDGE
LANGUAGE_OR_CULTURAL_MISREAD
RUBRIC_GAP
```

## 13. Dataset Builder

Dataset Builder باید یک job server-only و read-only نسبت به artifactهای محصول
باشد.

### 13.1 Eligibility

Example فقط در صورت تحقق همه موارد مجاز است:

- Consent scope معتبر؛
- tenant، campaign و brand identity قابل اثبات؛
- Agent Run و source Message موجود؛
- Prompt/Rule/Model و dependency hash کامل؛
- Human outcome معتبر؛
- داده deleted، legal-hold-conflicting یا stale-unsafe نباشد؛
- PII scan و secret scan پاس شود؛
- evidence refs server-side معتبر باشند.

### 13.2 Exclusion reasonها

```text
INELIGIBLE_NO_CONSENT
INELIGIBLE_INCOMPLETE_LINEAGE
INELIGIBLE_STALE_DEPENDENCY
INELIGIBLE_PII
INELIGIBLE_SECRET
INELIGIBLE_DELETED_SOURCE
INELIGIBLE_INVALID_EVIDENCE
INELIGIBLE_TENANT_SCOPE
```

### 13.3 Dataset Manifest

هر export باید immutable و دارای manifest باشد:

- dataset ID و schema version؛
- generation code commit SHA؛
- query/filter contract؛
- consent scope؛
- included/excluded counts by reason؛
- campaign/brand/language cohort counts؛
- source time window؛
- encrypted object path؛
- SHA-256 فایل‌ها؛
- creator و approver؛
- train/validation/test split IDs.

Export در private storage قرار می‌گیرد و URL عمومی یا signed URL بلندمدت مجاز
نیست.

## 14. Split و جلوگیری از Leakage

- Split باید بر اساس Campaign یا Brand انجام شود، نه row تصادفی؛
- نسخه‌های یک Direction نباید بین train و test پخش شوند؛
- Exampleهای یک thread باید در یک split بمانند؛
- frozen test set بعد از انتشار Candidate تغییر نمی‌کند؛
- Candidate Prompt نباید با پاسخ‌های test set نوشته یا tune شود؛
- dataset باید زبان‌ها، Sectionها و statusهای مختلف را پوشش دهد؛
- duplicate و near-duplicate باید قبل از split حذف شوند.

## 15. Eval Harness

Eval Harness باید Candidate configuration را بدون mutation داده Production روی
dataset frozen اجرا کند.

Candidate identity حداقل شامل موارد زیر است:

```text
provider + model
prompt_id + prompt_version
rule_version + rule_content_hash
retrieval configuration
structured-output schema version
code commit SHA
```

خروجی هر run:

- per-example result؛
- aggregate metrics و cohort breakdown؛
- evidence validation؛
- latency و token usage؛
- provider/parse failures؛
- regression list نسبت به baseline؛
- human review queue برای موارد ambiguous.

## 16. مسیر بهبود Prompt، Rule و Model

ترتیب ترجیحی:

1. رفع data contract و retrieval gap؛
2. اصلاح Prompt wording و structured output؛
3. اصلاح Rule/Rubric با version جدید؛
4. انتخاب Model مناسب‌تر؛
5. Fine-tuning فقط پس از اثبات نیاز.

هر تغییر Prompt یا Rule باید نسخه جدید داشته باشد. overwrite نسخه تاریخی ممنوع
است.

Release flow:

```text
Candidate created
  -> offline eval against frozen set
  -> red-team and privacy checks
  -> staging
  -> shadow or limited canary
  -> human review
  -> explicit production approval
  -> monitored rollout with rollback target
```

## 17. Fine-tuning Readiness

Fine-tuning فقط زمانی بررسی شود که:

- Prompt و Rule optimization به plateau رسیده باشد؛
- تعداد کافی Example باکیفیت و دارای Consent وجود داشته باشد؛
- label ontology پایدار باشد؛
- Human agreement قابل‌اندازه‌گیری باشد؛
- train/test leakage کنترل شده باشد؛
- PII، secrets و tenant isolation audit شده باشد؛
- baseline و rollback plan وجود داشته باشد؛
- هزینه نگهداری Model در برابر بهبود اثبات‌شده توجیه داشته باشد.

تعداد Example به‌تنهایی معیار آمادگی نیست. صدها Example سازگار و دقیق می‌توانند
از هزاران Conversation خام ارزشمندتر باشند.

برای Evaluator، ابتدا Rubric، Evidence Contract و Eval Harness بهبود می‌یابد.
Fine-tuning یک Evaluator بدون adjudication انسانی خطر بازتولید خطاهای همان
Evaluator را دارد.

## 18. Consent و Data Governance

### 18.1 Scopeهای پیشنهادی

```text
SERVICE_OPERATION
TENANT_ANALYTICS
TENANT_AGENT_IMPROVEMENT
GLOBAL_PRODUCT_IMPROVEMENT_OPT_IN
MODEL_TRAINING_OPT_IN
```

Consent برای `GLOBAL_PRODUCT_IMPROVEMENT_OPT_IN` مجوز Model Training نیست.
`MODEL_TRAINING_OPT_IN` باید مستقل، صریح و قابل لغو باشد.

### 18.2 اصول

- default استفاده بین Tenantها: ممنوع؛
- Tenant-only improvement نباید داده Tenant دیگر را بخواند؛
- Consent change باید versioned و auditable باشد؛
- revoked consent مانع exportهای آینده می‌شود و purge workflow لازم دارد؛
- داده minor، special-category یا legal-sensitive نیازمند policy مستقل است؛
- prompt injection داخل متن کاربر نباید policy Dataset Builder را تغییر دهد؛
- secrets و credentials هرگز Example مجاز نیستند.

## 19. Retention و Archive

Archive یک state عملیاتی است، نه Retention Policy. Row آرشیوشده همچنان در
database، index و backup وجود دارد.

### 19.1 Policy پیشنهادی

| Lifecycle | Hot database | UI | مرحله بعد |
| --- | --- | --- | --- |
| Campaign فعال | History کامل non-archived | 20 entry اخیر + Load earlier | بدون purge |
| Knowledge stale | logical archive فوری | مخفی از جریان جاری | retained by policy |
| Campaign بسته | retention قابل‌تنظیم؛ default پیشنهادی 12 ماه | read-only archive | export یا delete |
| بعد از retention | فقط در صورت Audit/Consent معتبر | خارج از UI عملیاتی | private cold storage یا purge |

Default دوازده‌ماهه یک پیشنهاد محصولی است و قبل از hard-code شدن باید با Legal،
contractهای مشتری و planهای تجاری تأیید شود.

### 19.2 Cold archive

- export immutable و encrypted؛
- manifest و checksum؛
- tenant-scoped object path؛
- lifecycle rule برای حذف؛
- restore فقط از workflow auditable؛
- حذف row عملیاتی بعد از تأیید export و policy؛
- legal hold مانع purge می‌شود.

### 19.3 Index و Pagination

برای query فعال، index پیشنهادی:

```sql
(thread_id, created_at desc) where archived_at is null
```

UI باید cursor-based pagination داشته باشد؛ offset pagination در Historyهای
درحال رشد می‌تواند ناسازگار و پرهزینه شود. شمارش UI باید روشن کند `entry` یعنی
Message، نه Conversation turn.

## 20. Security Contract

- تمام Dataset و Retention jobها server-only؛
- service-role secret هرگز وارد browser bundle نمی‌شود؛
- RLS و FORCE RLS برای جدول‌های جدید؛
- writeهای حساس فقط RPC محدود و allowlisted؛
- evidence refs قبل از persistence و export server-side validate می‌شوند؛
- raw provider response و secret در logs/dataset ممنوع؛
- exportها private و encrypted؛
- cross-campaign و cross-tenant join باید fail closed باشد؛
- deletion request باید source rows، exports و derived indexes را پوشش دهد؛
- audit log باید actor، scope، dataset version و action را ثبت کند.

## 21. Failure Modes و Red Team

| ریسک | کنترل |
| --- | --- |
| Selection bias؛ فقط خروجی‌های Saveشده دیده شوند | نمونه‌گیری از Approved، Rejected و Abandoned با وزن روشن |
| Evaluator خودش Ground Truth شود | adjudication انسانی و outcome مستقل |
| Tenant data leakage | scope key اجباری، RLS، export جدا و cross-tenant tests |
| Stale Knowledge contamination | dependency IDs/hashes و exclusion fail-closed |
| Train/test leakage | split بر اساس Campaign/Brand/thread |
| PII یا secret در Prompt | scan، redaction، exclusion و incident path |
| User edit اشتباهاً AI output تلقی شود | immutable version origin و actor |
| حذف مشتری در derived dataset اعمال نشود | lineage index و purge manifest |
| Metric gaming | چند metric و human audit؛ عدم اتکا به approval rate تنها |
| Prompt injection روی pipeline | متن کاربر data است، نه instruction برای job |
| زبان فارسی/RTL کم‌نماینده باشد | cohort coverage و language-specific review |
| Archive نامحدود رشد کند | retention scheduler، cold export و purge |

## 22. Observability

Dashboard داخلی باید حداقل این موارد را بدون نمایش متن خصوصی گزارش کند:

- generated/saved/approved/rejected counts؛
- outcome coverage و lineage completeness؛
- eligible/excluded dataset counts by reason؛
- dataset export age و checksum state؛
- evaluator agreement و disagreement by cohort؛
- prompt/rule/model version distribution؛
- provider errors، parse failures، latency و usage؛
- retention backlog، purge failures و legal holds؛
- cross-tenant access denial و security alerts.

Alertها نباید raw Prompt، Response، key یا PII را در notification قرار دهند.

## 23. مراحل پیشنهادی Implementation

### Phase 0: Policy decisions

- تعیین Ownerهای Product، Data، Security و Legal؛
- تعریف Consent scopes؛
- تأیید retention defaults؛
- تعریف Human outcome ontology؛
- تصمیم درباره Tenant-only و global opt-in.

Exit criteria: policy مکتوب و approval مسئولان؛ بدون schema change.

### Phase 1: Outcome instrumentation

- migration additive برای append-only outcome events؛
- ثبت event اتمیک در Save/Edit/Approve/Replace؛
- lineage completeness report؛
- RLS/FORCE RLS و service-role-only tests.

Exit criteria: تمام actionهای هدف event دقیق و idempotent ثبت کنند.

### Phase 2: Direction versioning

- immutable direction versions؛
- content hash server-authoritative؛
- اتصال Approval و Evaluation به نسخه دقیق؛
- backfill محافظه‌کارانه؛ موارد مبهم `UNKNOWN_LEGACY` شوند.

Exit criteria: هیچ edit تاریخی overwrite نشود و Source-to-Approved diff قابل
بازسازی باشد.

### Phase 3: History lifecycle

- cursor pagination؛
- initial UI window برابر 20 entry؛
- `Load earlier history`؛
- partial index؛
- retention scheduler، export manifest و purge dry-run.

Exit criteria: دیتابیس و UI با History بزرگ رفتار bounded داشته باشند.

### Phase 4: Dataset Builder

- eligibility/exclusion engine؛
- consent، PII و secret checks؛
- deterministic normalization؛
- immutable export و manifest؛
- campaign-level split و deduplication.

Exit criteria: اجرای دوباره با source و code یکسان همان hashes و counts را تولید
کند.

### Phase 5: Eval Harness

- baseline configuration؛
- frozen eval set؛
- Agent و Evaluator metrics؛
- cohort reports؛
- human adjudication queue؛
- regression thresholds.

Exit criteria: Candidate بدون دسترسی نوشتن به Production قابل مقایسه با baseline
باشد.

### Phase 6: Controlled improvement

- candidate registry؛
- staging/shadow/canary؛
- explicit release approval؛
- rollback؛
- post-release monitoring.

Exit criteria: هیچ Candidate بدون evidence، review و rollback target منتشر نشود.

### Phase 7: Optional Fine-tuning

- readiness review؛
- dedicated consent-filtered dataset؛
- independent test set؛
- security and legal sign-off؛
- cost/quality comparison با Prompt-only baseline.

Exit criteria: Fine-tuning فقط در صورت بهبود معنی‌دار و بدون regression تصویب
شود.

## 24. Test Strategy

### Unit

- outcome transition mapping؛
- content hashing و deterministic diff؛
- eligibility/exclusion reasonها؛
- PII/secret redaction؛
- consent resolution؛
- dataset schema validation؛
- cohort metric calculations.

### Database

- append-only constraints؛
- unique version numbers و immutable versions؛
- atomic artifact + event writes؛
- RLS/FORCE RLS؛
- anon/authenticated denial؛
- service-role minimal grants؛
- tenant/campaign isolation؛
- retention idempotency و legal-hold behavior.

### Integration

- Generate -> Save -> Edit -> Approve lineage؛
- Replace و approval removal؛
- Evaluator result به exact content hash؛
- stale dependency exclusion؛
- consent revoke و purge propagation؛
- deterministic dataset export؛
- cursor pagination بدون duplicate/gap.

### Eval regression

- frozen examples؛
- Persian/English و RTL cohorts؛
- evidence validation؛
- false-positive/false-negative review؛
- provider failure و malformed output؛
- prompt injection و tenant-leakage adversarial cases.

## 25. معیارهای آمادگی برای استفاده از داده

قبل از اینکه داده در Eval یا Training استفاده شود:

- Consent برای 100% Exampleها قابل اثبات باشد؛
- lineage و dependency hashes کامل باشند؛
- هیچ secret شناخته‌شده وجود نداشته باشد؛
- PII policy اجرا و audit شده باشد؛
- tenant scope ambiguity صفر باشد؛
- dataset manifest و checksum موجود باشد؛
- test split مستقل و frozen باشد؛
- مسئول انسانی export را approve کرده باشد؛
- deletion و consent-revocation path تست شده باشد.

## 26. تصمیم‌های باز

موارد زیر قبل از implementation نهایی نیازمند تصمیم‌اند:

1. Retention پیش‌فرض و تفاوت آن در planهای مشتری؛
2. تعریف دقیق Campaign close و legal hold؛
3. سطح Opt-in برای tenant analytics، global improvement و training؛
4. Owner انسانی adjudication و release؛
5. reason codeهای اجباری برای Reject/Replace؛
6. ابزار PII detection برای فارسی و انگلیسی؛
7. storage format و region برای cold archive؛
8. حداقل coverage لازم پیش از experiment؛
9. thresholdهای regression در هر cohort؛
10. اینکه Fine-tuning در کدام Agentها اصولاً مجاز باشد.

## 27. تصمیم پیشنهادی فعلی

- ابتدا Outcome Events، Direction Versioning و Consent Contract اجرا شوند؛
- History دیتابیس برای Audit حفظ شود، اما UI اولیه 20 entry باشد؛
- Archive با Retention و cold-storage lifecycle تکمیل شود؛
- داده ابتدا برای Eval و Prompt/Rule improvement استفاده شود؛
- Fine-tuning تا زمان وجود dataset مجاز، versioned و human-labeled انجام نشود؛
- هر تغییر Agent یا Evaluator فقط از مسیر Offline Eval، Staging و Human Release
  عبور کند.

این ترتیب بیشترین ارزش یادگیری را با کمترین ریسک امنیتی، حقوقی و Product
Integrity فراهم می‌کند.
