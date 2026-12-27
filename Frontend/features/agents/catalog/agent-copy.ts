import type { AppLocale } from "@/lib/i18n/config";

const AGENT_FA: Record<string, { name: string; description: string }> = {
  IMAGE_GENERATOR: {
    name: "طراح گرافیک",
    description: "پشتیبانی کاوش بصری برای جهت‌های تأییدشده برند.",
  },
  VIDEO_GENERATOR: {
    name: "کارگردان",
    description: "کارگردانی و ساخت فیلم هم‌راستا با مغز برند.",
  },
  CAMPAIGN_MAKER: {
    name: "طراح کمپین",
    description: "پشتیبانی ساختار کمپین برای تبدیل راهبرد به اقدام بازار.",
  },
  BRAND_DIGITAL_ACTIVATION: {
    name: "دوقلوی دیجیتال برند",
    description: "پشتیبانی فعال‌سازی دیجیتال برای به‌کارگیری مغز برند در کانال‌ها.",
  },
  STORY_TELLER: {
    name: "قصه‌گو",
    description: "پشتیبانی توسعه روایت برای قصه‌گویی راهبردی برند.",
  },
  AVATAR: {
    name: "مروج برند",
    description: "پشتیبانی آواتار برند برای ساخت پرسونای هم‌راستا با برند.",
  },
  DETAIL_DESIGN: {
    name: "طراحی جزئیات",
    description: "پشتیبانی طراحی دقیق برای پالایش دارایی‌های برند.",
  },
  SECURE_CHAT: {
    name: "گفتگوی امن",
    description: "پشتیبانی گفتگوی خصوصی و امن برای برند شما.",
  },
  BEXLOGIX: {
    name: "بکس‌لاجیکس",
    description: "پشتیبانی لجستیک عملیاتی برای فعال‌سازی برند.",
  },
  CAMPAIGN_STUDIO: {
    name: "استودیو کمپین",
    description: "فضای ساخت و اجرای کمپین برند.",
  },
};

const SLUG_TO_KEY: Record<string, string> = {
  "graphic-designer": "IMAGE_GENERATOR",
  director: "VIDEO_GENERATOR",
  "campaign-designer": "CAMPAIGN_MAKER",
  "brand-digital-activation": "BRAND_DIGITAL_ACTIVATION",
  "story-teller": "STORY_TELLER",
  "brand-promoter": "AVATAR",
  "detail-design": "DETAIL_DESIGN",
  "secure-chat": "SECURE_CHAT",
  bexlogix: "BEXLOGIX",
};

export function localizeAgentName(
  key: string,
  name: string,
  locale: AppLocale,
) {
  if (locale !== "fa") return name;
  return AGENT_FA[key]?.name ?? name;
}

export function localizeAgentDescription(
  key: string,
  description: string,
  locale: AppLocale,
) {
  if (locale !== "fa") return description;
  return AGENT_FA[key]?.description ?? description;
}

export function localizeAgentSlug(slug: string, locale: AppLocale) {
  if (locale !== "fa") return null;
  const key = SLUG_TO_KEY[slug];
  return key ? AGENT_FA[key]?.name ?? null : null;
}
