import type { AppLocale } from "@/lib/i18n/config";
import type {
  IntakeQuestion,
  IntakeSection,
  IntakeSectionWithQuestions,
} from "@/features/questionnaire/types";

type Copy = { title: string; help?: string };

const SECTION_FA: Record<string, string> = {
  COMPANY: "شرکت",
  CONSUMER_MARKET_SEGMENTATION: "بخش‌بندی مصرف‌کننده / بازار",
  USER_PERSONA: "پرسونای کاربر",
  PRODUCTS_SERVICES: "محصولات / خدمات",
  CONTEXT: "زمینه",
  STYLE_TONE_OF_VOICE: "سبک / لحن برند",
};

const QUESTION_FA: Record<string, Copy> = {
  DEFINITION_OF_PRIMARY_MAIN_AND_SECONDARY_TARGET_AUDIENCES: {
    title: "تعریف مخاطبان هدف اصلی، محوری و فرعی",
    help: "گروه‌های مخاطب هدف اصلی، محوری و فرعی را تعریف کنید و تفاوت‌ها و اولویت‌هایشان را توضیح دهید.",
  },
  TARGET_AUDIENCE_DEMOGRAPHICS_DEFINITION: {
    title: "تعریف جمعیت‌شناختی مخاطب هدف",
    help: "جزئیات جمعیت‌شناختی مخاطب هدف را بنویسید؛ مانند سن، جنسیت، موقعیت، درآمد و موارد مشابه.",
  },
  TARGET_AUDIENCE_PSYCHOGRAPHICS_DEFINITION: {
    title: "تعریف روان‌شناختی مخاطب هدف",
    help: "ویژگی‌های روان‌شناختی مخاطب هدف را مشخص کنید؛ سبک زندگی، علایق، نگرش‌ها و ارزش‌ها.",
  },
  TARGET_AUDIENCE_ECONOMIC_CHARACTERISTICS: {
    title: "ویژگی‌های اقتصادی مخاطب هدف",
    help: "ویژگی‌های اقتصادی مخاطب هدف را شرح دهید؛ مانند سطح درآمد، قدرت خرید و عادت‌های خرج‌کردن.",
  },
  TARGET_AUDIENCE_SOCIOGRAPHIC: {
    title: "ویژگی‌های جامعه‌شناختی مخاطب هدف",
    help: "بینش جامعه‌شناختی بدهید؛ جایگاه اجتماعی، وابستگی‌های گروهی و تأثیرهای فرهنگی مخاطب هدف.",
  },
  TARGET_PERSONAS: {
    title: "پرسوناهای هدف",
    help: "نمایه دقیقی از پرسوناهای هدف بسازید؛ شامل اطلاعات جمعیت‌شناختی، روان‌شناختی و رفتاری.",
  },
  TARGET_PERSONAS_AND_LIFESTYLE: {
    title: "پرسوناهای هدف و سبک زندگی",
    help: "سبک زندگی پرسوناهای هدف را شرح دهید؛ برنامه روزانه، سرگرمی‌ها و فعالیت‌های فراغت.",
  },
  THE_PAINS_OF_TARGET_PERSONAS: {
    title: "دغدغه‌ها و دردهای پرسوناهای هدف",
    help: "ترس‌ها، نگرانی‌ها یا دردهایی را مشخص کنید که پرسوناهای هدف می‌خواهند از آن‌ها دوری کنند یا بر آن‌ها غلبه کنند.",
  },
  THE_VALUES_OF_TARGET_PERSONAS: {
    title: "ارزش‌های پرسوناهای هدف",
    help: "ارزش‌های اصلی پرسوناهای هدف را بنویسید؛ ارزش‌هایی که روی تصمیم خریدشان اثر می‌گذارد.",
  },
  THE_ASPIRATIONS_OF_TARGET_PERSONAS: {
    title: "آرزوها و اهداف پرسوناهای هدف",
    help: "آرزوها، رؤیاها و هدف‌های پرسوناهای هدف را شرح دهید تا انگیزه‌هایشان روشن شود.",
  },
  TARGET_PERSONA_S_HOBBIES: {
    title: "سرگرمی‌های پرسونای هدف",
    help: "سرگرمی‌ها و علایق رایج پرسوناهای هدف را فهرست کنید که ممکن است روی خریدشان اثر بگذارد.",
  },
  TARGET_PERSONA_S_PERSONALITY_TEMPERAMENT: {
    title: "شخصیت و خلق‌وخوی پرسونای هدف",
    help: "ویژگی‌های شخصیتی و خلق‌وخوی پرسوناهای هدف را شرح دهید؛ مثلاً برون‌گرا، تحلیل‌گر یا ماجراجو.",
  },
  COMPANY_OVERVIEW_INTRODUCTION: {
    title: "معرفی / نمای کلی شرکت",
    help: "معرفی کوتاهی از برند بنویسید؛ شامل نام، صنعت، تاریخ تأسیس و خلاصه‌ای از آنچه ارائه می‌کند.",
  },
  BRAND_ESSENCE_CORE_VALUES: {
    title: "جوهر برند / ارزش‌های اصلی",
    help: "ایده بنیادی یا هسته احساسی هویت و مقصود برند را تعریف کنید. ارزش و شخصیتی را خلاصه کنید که در همه محصولات و ارتباطات ثابت می‌ماند.",
  },
  COMPANY_BACKGROUND: {
    title: "پیشینه شرکت",
    help: "تاریخچه شرکت را مرور کنید؛ داستان تأسیس، نقاط عطف مهم و تحول در طول زمان.",
  },
  PRESENT_NARRATIVE: {
    title: "روایت اکنون",
    help: "داستان فعلی برند را شرح دهید؛ امروز چگونه دیده می‌شود، در چه مرحله‌ای است و مشتریان الان چگونه با آن ارتباط می‌گیرند.",
  },
  FUTURE_NARRATIVE: {
    title: "روایت آینده",
    help: "داستان آینده برند را تصویر کنید؛ به کجا می‌خواهد برسد، چگونه تحول می‌یابد و چه اثر بلندمدتی می‌جوید.",
  },
  BRAND_ARCHETYPE: {
    title: "کهن‌الگوی برند",
    help: "کهن‌الگویی را مشخص کنید که برند را بهتر نمایندگی می‌کند؛ مثلاً قهرمان، مراقب یا کاوشگر، و بگویید چرا با شخصیت برند هم‌خوان است.",
  },
  BRAND_ARCHITECTURE: {
    title: "معماری برند",
    help: "شرح دهید زیربرندها یا خطوط محصول چگونه زیر برند اصلی سازمان یافته‌اند؛ مثلاً خانه برند یا برندهای مستقل.",
  },
  BRAND_POSITIONING: {
    title: "جایگاه‌یابی برند",
    help: "توضیح دهید برند نسبت به رقبا چگونه در بازار جای گرفته است؛ بخش هدف، منافع یکتا و ارزش ادراک‌شده.",
  },
  BRAND_PURPOSE: {
    title: "مقصود برند",
    help: "دلیل وجود برند فراتر از سود را تعریف کنید؛ مانند اثر اجتماعی یا احساسی که می‌خواهد داشته باشد.",
  },
  BRAND_VISION: {
    title: "چشم‌انداز برند",
    help: "بیانیه چشم‌انداز برند را بنویسید و وضعیت ایده‌آل آینده‌ای را توصیف کنید که شرکت می‌خواهد به آن برسد.",
  },
  BRAND_MISSION: {
    title: "مأموریت برند",
    help: "بیانیه مأموریت برند را بنویسید؛ هدف و مقاصد آن در بستر کسب‌وکار.",
  },
  BRAND_SLOGAN: {
    title: "شعار برند",
    help: "شعاری کوتاه و ماندگار بنویسید که وعده برند، اثر احساسی یا تمایز اصلی را در چند واژه قدرتمند برساند.",
  },
  BRAND_STRATEGIC_RECOURSES: {
    title: "منابع راهبردی برند",
    help: "منابع کلیدی را مشخص کنید که برند برای اجرای راهبرد به آن‌ها تکیه دارد؛ انسانی، مالی، فناورانه و مانند آن.",
  },
  KEY_SUCCESS_FACTORS: {
    title: "عوامل کلیدی موفقیت",
    help: "عوامل حیاتی موفقیت برند یا کسب‌وکار را مشخص کنید؛ مانند کیفیت محصول، رضایت مشتری و نوآوری.",
  },
  CURRENT_REVENUE_MODEL: {
    title: "مدل درآمد فعلی",
    help: "جریان‌های درآمد فعلی برند را شرح دهید؛ فروش، اشتراک، خدمات یا شراکت.",
  },
  STRATEGIC_PARTNERS: {
    title: "شرکای راهبردی",
    help: "شرکا، سازمان‌ها یا تأمین‌کنندگان بیرونی مهمی را مشخص کنید که از رشد، توزیع یا نوآوری برند پشتیبانی می‌کنند.",
  },
  PRODUCT_SERVICE_GROUPS: {
    title: "گروه‌های محصول / خدمت",
    help: "محصولات را در گروه‌ها یا خطوط دسته‌بندی کنید و برای هر گروه توضیح کوتاهی بنویسید.",
  },
  PRODUCT_SERVICES_PRICE_POSITIONING: {
    title: "جایگاه قیمتی محصولات / خدمات",
    help: "توضیح دهید محصولات نسبت به رقبا چگونه از نظر قیمت جای گرفته‌اند؛ مخاطب هدف و ویژگی‌های متمایز.",
  },
  PRODUCT_SERVICES_FEATURES: {
    title: "ویژگی‌های محصولات / خدمات",
    help: "ویژگی‌های کلیدی هر محصول را شرح دهید که مشتریان باید بدانند.",
  },
  PRODUCT_SERVICES_SOLUTION_OFFERING_PAIN_RELATED: {
    title: "راه‌حل محصولات / خدمات برای درد مشتری",
    help: "توضیح دهید محصول یا خدمت چگونه درد مشتری را مستقیم حل می‌کند؛ چه مسئله‌ای را برمی‌دارد، کم می‌کند یا به تجربه مثبت تبدیل می‌کند.",
  },
  PRODUCT_SERVICES_S_COMPETITIVE_ADVANTAGE: {
    title: "مزیت رقابتی محصولات / خدمات",
    help: "مزیت‌های رقابتی محصولات را توضیح دهید؛ چه چیزی آن‌ها را بهتر یا متفاوت از رقبا می‌کند.",
  },
  PRODUCT_SERVICES_BENEFITS_EMOTIONAL_FUNCTIONAL: {
    title: "منافع احساسی و کارکردی محصولات / خدمات",
    help: "منافع احساسی و کارکردی محصولات برای مشتریان را فهرست کنید.",
  },
  PRODUCT_SERVICES_SWOT: {
    title: "تحلیل SWOT محصولات / خدمات",
    help: "برای محصولات تحلیل SWOT انجام دهید؛ قوت‌ها، ضعف‌ها، فرصت‌ها و تهدیدها.",
  },
  PRODUCT_SERVICES_POD: {
    title: "نقاط تمایز محصولات / خدمات",
    help: "نقاط تمایز (POD) را مشخص کنید که محصولات را از دیگران در بازار جدا می‌کند.",
  },
  PRODUCT_SERVICES_POP: {
    title: "نقاط برابری محصولات / خدمات",
    help: "نقاط برابری (POP) محصولات را روشن کنید؛ ویژگی‌ها یا منافعی که برای استاندارد صنعت یا انتظار مشتری ضروری است.",
  },
  PRODUCT_SERVICE_DEVELOPMENT_STRATEGY_ROADMAP: {
    title: "راهبرد / نقشه توسعه محصول یا خدمت",
    help: "برنامه یا نقشه توسعه محصولات یا خدمات را بنویسید؛ مراحل نوآوری، آزمون و عرضه به بازار.",
  },
  MARKETING_PLANS_AND_STRATEGY: {
    title: "برنامه‌ها و راهبرد بازاریابی",
    help: "برنامه و راهبرد کلی بازاریابی را بنویسید؛ هدف‌ها، تاکتیک‌ها، کانال‌ها، بودجه و سنجش موفقیت.",
  },
  SALES_STRATEGY: {
    title: "راهبرد فروش",
    help: "راهبرد فروش را شرح دهید؛ تبدیل سرنخ به مشتری، مدل قیمت‌گذاری و ساختار تیم فروش.",
  },
  MARKET_OVERVIEW: {
    title: "نمای کلی بازار",
    help: "نمایی از بازاری که برند در آن فعالیت می‌کند بدهید؛ اندازه، نرخ رشد، بخش‌بندی و فرصت‌های کلیدی.",
  },
  MARKET_SIZE: {
    title: "اندازه بازار",
    help: "اندازه کل بازار برند را برآورد و شرح دهید؛ پایگاه مشتری بالقوه، حجم فروش و فرصت درآمد.",
  },
  INDUSTRY_MARKET_TRENDS: {
    title: "روندهای بازار صنعت",
    help: "روندهای گسترده‌تر صنعت را خلاصه کنید؛ پیشرفت فناوری، تغییر مقررات یا جابه‌جایی انتظار مشتری.",
  },
  EVOLVING_MARKET_TRENDS: {
    title: "روندهای در حال تحول بازار",
    help: "روندهای فعلی و نوظهور مرتبط با صنعت را شرح دهید و بگویید چگونه ممکن است روی برند اثر بگذارند.",
  },
  COMPETITORS_MARKET_PLAYERS_MARKET_SHARE_DETAILS: {
    title: "رقبا و بازیگران بازار (سهم بازار)",
    help: "رقبای اصلی و دیگر بازیگران مهم بازار را فهرست کنید؛ سهم تقریبی بازار و نقاط قوتشان.",
  },
  ALTERNATIVE_SOLOUTIONS_ALTERNATE_COMPETITORS: {
    title: "راه‌حل‌های جایگزین / رقبای غیرمستقیم",
    help: "رقبا و راه‌حل‌های جایگزینی را فهرست کنید که کاربر ممکن است به‌جای شما انتخاب کند و در همان بخش یا صنعت شما نیستند.",
  },
  UNIQUE_FEATURES_OF_THREE_MAIN_COMPETITORS: {
    title: "ویژگی‌های یکتای سه رقیب اصلی",
    help: "ویژگی‌ها یا قوت‌های یکتای سه رقیب اصلی را مشخص و شرح دهید که آن‌ها را در بازار متمایز می‌کند.",
  },
  COMPETITORS_MARKETING_STRATEGY: {
    title: "راهبرد بازاریابی رقبا",
    help: "خلاصه کنید رقبای اصلی چگونه بازاریابی می‌کنند؛ پیام‌های کلیدی، کانال‌ها و روش‌های جایگاه‌یابی.",
  },
  COMPETITORS_SALES_STRATEGY: {
    title: "راهبرد فروش رقبا",
    help: "روش‌های فروش و توزیع رقبا را شرح دهید؛ مدل قیمت، شراکت‌ها و جذب مشتری.",
  },
  EVENTS_AND_SEASONS_IMPACTING_DEMAND_AND_CONSUMER_BEHAVIOR: {
    title: "رویدادها و فصل‌های مؤثر بر تقاضا و رفتار مصرف‌کننده",
    help: "رویدادها، تعطیلات یا الگوهای فصلی را مشخص کنید که تقاضای محصولات یا خدمات را تغییر می‌دهد و رفتار مصرف‌کننده را عوض می‌کند.",
  },
  STYLE_PILLARS: {
    title: "ستون‌های سبک",
    help: "شش ستون سبکی را تعریف کنید که طراحی و ارائه محصولات را هدایت می‌کند؛ مثلاً مینیمالیسم، ظرافت یا نوآوری.",
  },
  DESIGN_PHILOSOPHY: {
    title: "فلسفه طراحی",
    help: "اصول راهنمای رویکرد طراحی را توضیح دهید؛ چگونه کارکرد، زیبایی و احساس ارزش‌های برند را بیان می‌کنند.",
  },
  DESIGN_PERSONALITY: {
    title: "شخصیت طراحی",
    help: "ویژگی‌های شخصیتی محصولات و طراحی را طوری شرح دهید که گویی شخصیت دارند؛ مثلاً جسور، فاخر یا دوستانه.",
  },
  BRAND_MAIN_COLORS_HEX_CODE: {
    title: "رنگ‌های اصلی برند (کد HEX)",
    help: "رنگ‌های اصلی و فرعی برند را با کد HEX دقیق تعریف کنید و نقش هر رنگ را در حال‌وهوا، سلسله‌مراتب و یکدستی بصری توضیح دهید.",
  },
  VISUAL_IDENTITY_CORE: {
    title: "هسته هویت بصری",
    help: "عناصر اصلی هویت بصری محصولات را شرح دهید؛ کاربرد لوگو، پالت رنگ، تایپوگرافی و تصویرسازی.",
  },
  PRODUCT_DESIGN_CONSIDERATION: {
    title: "ملاحظات طراحی محصول",
    help: "فلسفه کلی طراحی محصولات را شرح دهید؛ ملاحظات کارکردی و زیبایی‌شناختی.",
  },
  PACKAGING_DESIGN_CONSIDERATION: {
    title: "ملاحظات طراحی بسته‌بندی",
    help: "طراحی بسته‌بندی مطلوب محصولات را شرح دهید؛ مواد، قالب‌ها و تم‌های طراحی.",
  },
  FASHION_DESIGN_CONSIDERATION: {
    title: "ملاحظات طراحی مد",
    help: "عناصر و زیبایی‌شناسی طراحی مد محصولات را شرح دهید؛ رنگ، نقش، مواد و تأثیرهای سبکی.",
  },
  GRAPHIC_PRINT_DESIGN_CONSIDERATION: {
    title: "ملاحظات طراحی گرافیک / چاپ",
    help: "راهنمای طراحی مواد چاپی و گرافیکی محصولات را شرح دهید؛ بروشور، تراکت و مانند آن.",
  },
  SPACE_DESIGN_CONSIDERATION: {
    title: "ملاحظات طراحی فضا",
    help: "شرح دهید فضاهای فیزیکی مانند فروشگاه یا غرفه نمایشگاه چگونه باید طراحی شوند تا برند را بازتاب دهند.",
  },
  PROMOTIONAL_ITEMS_AND_MERCHANDIZES_CONSIDERATION: {
    title: "ملاحظات اقلام تبلیغاتی و مرچندایز",
    help: "مرچندایز و اقلام تبلیغاتی مطلوب محصولات را شرح دهید؛ مواد، قالب‌ها و تم‌های طراحی.",
  },
  NON_NEGOTIABLE_STYLE_RULES_FOR_DESIGN: {
    title: "قواعد غیرقابل مذاکره سبک طراحی",
    help: "قواعد مطلق برند برای محصولات را مشخص کنید که نباید نقض شوند؛ مثلاً هرگز از رنگ خاصی استفاده نشود.",
  },
  DEFINING_TONE_OF_VOICE: {
    title: "تعریف لحن برند",
    help: "لحن کلی ارتباطات را شرح دهید؛ رسمی، خودمانی، بازیگوش، مقتدر و مانند آن.",
  },
  DEFINING_THE_BRAND_LANGUEAGE: {
    title: "تعریف زبان برند",
    help: "لحنی را تعریف کنید که برند را نمایندگی می‌کند؛ ویژگی‌های کلیدی و راهنمای یکدستی.",
  },
  TONE_OF_VOICE_STYLE_STACK: {
    title: "لایه‌های سبکی لحن برند",
    help: "لایه‌های سلسله‌مراتبی سبک لحن را بنویسید که ارتباط برند را در موقعیت‌های مختلف هدایت می‌کند.",
  },
  GUIDELINES_FOR_PRODUCT_TONE_OF_VOICE_DOS_AND_DON_TS: {
    title: "راهنمای لحن محصول (بایدها و نبایدها)",
    help: "راهنمای مشخص لحن مورد استفاده برای محصولات را بنویسید؛ رفتارهایی که باید رعایت یا پرهیز شوند.",
  },
  SOCIAL_MEDIA_TONE_OF_VOICE_EXAMPLES: {
    title: "نمونه‌های لحن در شبکه‌های اجتماعی",
    help: "نمونه‌هایی از لحن برند در شبکه‌های اجتماعی بیاورید که نشان دهد برند چگونه با مخاطب ارتباط می‌گیرد.",
  },
  BLOG_POST_TONE_OF_VOICE_EXAMPLES: {
    title: "نمونه‌های لحن در نوشته‌های وبلاگ",
    help: "نمونه‌هایی از لحن و سبک نوشته‌های وبلاگ بیاورید که شخصیت برند را منتقل می‌کند.",
  },
  PRODUCT_ADVERTORIAL_TONE_EXAMPLES: {
    title: "نمونه‌های لحن رپورتاژ محصول",
    help: "نمونه‌هایی از لحن و سبک محتوای رپورتاژ برای معرفی محصولات بیاورید.",
  },
  TONE_OF_VOICE_EXAMPLES_IN_PACKAGING: {
    title: "نمونه‌های لحن روی بسته‌بندی",
    help: "نمونه‌هایی از زبان و لحن روی بسته‌بندی محصول بیاورید که شخصیت برند را منتقل می‌کند.",
  },
  POINT_OF_SALE_TONE_EXAMPLES: {
    title: "نمونه‌های لحن در نقطه فروش",
    help: "نمونه‌هایی از لحن و پیام در نقطه فروش بیاورید که مشتری را درگیر می‌کند.",
  },
  SHORT_COPYWRITING_TONE_EXAMPLES: {
    title: "نمونه‌های لحن متن کوتاه",
    help: "نمونه‌هایی از لحن و سبک متن کوتاه بیاورید؛ مانند شعار یا تگ‌لاین برای توصیف محصولات.",
  },
};

export function localizeSectionTitle(
  key: string,
  title: string,
  locale: AppLocale,
) {
  if (locale !== "fa") return title;
  return SECTION_FA[key] ?? title;
}

export function localizeQuestion<T extends Pick<IntakeQuestion, "key" | "questionText" | "helpText">>(
  question: T,
  locale: AppLocale,
): T {
  if (locale !== "fa") return question;
  const copy = QUESTION_FA[question.key];
  if (!copy) return question;
  return {
    ...question,
    questionText: copy.title,
    helpText: copy.help ?? question.helpText,
  };
}

export function localizeSection<T extends IntakeSection>(
  section: T,
  locale: AppLocale,
): T {
  if (locale !== "fa") return section;
  return {
    ...section,
    title: localizeSectionTitle(section.key, section.title, locale),
  };
}

export function localizeSectionWithQuestions(
  section: IntakeSectionWithQuestions,
  locale: AppLocale,
): IntakeSectionWithQuestions {
  if (locale !== "fa") return section;
  return {
    ...localizeSection(section, locale),
    questions: section.questions.map((question) =>
      localizeQuestion(question, locale),
    ),
  };
}
