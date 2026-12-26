/** Persian empty-chat welcome: who this skill is, plus what it can make. */
export type EmptyChatWelcome = {
  title: string;
  intro: string;
  detail?: string;
};

export function emptyChatWelcome({
  agentName,
  agentKey,
  brandName,
  vipSkillKey,
  skillRuntime,
  brandChat = false,
}: {
  agentName: string;
  agentKey: string;
  brandName: string;
  vipSkillKey?: string | null;
  skillRuntime?: string | null;
  brandChat?: boolean;
}): EmptyChatWelcome {
  const brand = brandName.trim() || "این برند";
  const hay = `${agentKey} ${skillRuntime ?? ""} ${vipSkillKey ?? ""} ${agentName}`.toLowerCase();
  if (brandChat) return brandWelcome(brand);
  return skillWelcome(hay, brand);
}

function welcome(intro: string, detail?: string): EmptyChatWelcome {
  return {
    title: "خوش آمدید! 👋",
    intro,
    detail,
  };
}

function brandWelcome(brand: string): EmptyChatWelcome {
  return welcome(
    `این گفتگوی ${brand} است. بگویید چه می‌خواهید تا مهارت مسئول همان کار، خودش را برای ${brand} معرفی کند.`,
  );
}

function skillWelcome(hay: string, brand: string): EmptyChatWelcome {
  if (/copy[\s_-]*writ/.test(hay)) {
    return welcome(
      `من کپی‌رایتر ${brand} هستم و مسئول نوشتن متن تایید‌شده برای ${brand} با استفاده از دانش و قوانین واقعی برند هستم.`,
    );
  }
  if (/video[\s_-]*director/.test(hay)) {
    return welcome(
      `من کارگردان ویدیوی ${brand} هستم و مسئول سناریو و هدایت فیلم‌های تایید‌شده برای ${brand} با استفاده از دانش و ابزارهای واقعی برند هستم.`,
    );
  }
  if (/video/.test(hay)) {
    return welcome(
      `من تولیدکننده ویدیوی ${brand} هستم و مسئول اجرای فیلم‌های تایید‌شده برای ${brand} با استفاده از دانش و ابزارهای واقعی برند هستم.`,
    );
  }
  if (/campaign/.test(hay)) {
    return welcome(
      `من مدیر کمپین ${brand} هستم و مسئول طراحی کمپین تایید‌شده برای ${brand} با استفاده از دانش واقعی برند هستم.`,
    );
  }
  if (/publication/.test(hay)) {
    return welcome(
      `من مسئول انتشارات ${brand} هستم و مسئول آماده‌سازی نشریه تایید‌شده برای ${brand} با استفاده از دانش واقعی برند هستم.`,
    );
  }
  if (/social/.test(hay)) {
    return welcome(
      `من مدیر شبکه‌های اجتماعی ${brand} هستم و مسئول پست‌های تایید‌شده برای ${brand} با استفاده از دانش واقعی برند هستم.`,
    );
  }
  if (/calendar/.test(hay)) {
    return welcome(
      `من مسئول تقویم محتوای ${brand} هستم و تقویم تایید‌شده را با دانش واقعی برند می‌چینم.`,
    );
  }
  if (/scientific/.test(hay)) {
    return welcome(
      `من نویسنده وضوح علمی ${brand} هستم و مسئول متن علمی شفاف برای ${brand} با استفاده از دانش تایید‌شده برند هستم.`,
    );
  }
  if (/knowledge/.test(hay)) {
    return welcome(
      `من مهارت دانش ${brand} هستم و مسئول پاسخ از دانش واقعی ${brand} هستم.`,
    );
  }
  if (/identity/.test(hay)) {
    return welcome(
      `من مسئول هویت ${brand} هستم و مراقب یکدستی هویت تایید‌شده ${brand} هستم.`,
    );
  }
  if (/visual[\s_-]*brief/.test(hay)) {
    return welcome(
      `من کارگردان بریف بصری ${brand} هستم و مسئول بریف تصویری تایید‌شده برای ${brand} با استفاده از دانش واقعی برند هستم.`,
    );
  }
  if (/image|graphic|poster/.test(hay)) {
    return welcome(
      `من تولیدکننده تصویر ${brand} هستم و مسئول اجرای تصاویر تایید‌شده برای ${brand} با استفاده از دانش و ابزارهای واقعی برند هستم.`,
      `توانایی و مسئولیت من ساخت پوستر، بروشور، کاتالوگ، بنر، پست شبکه اجتماعی، بسته‌بندی و اینفوگرافیک است.`,
    );
  }
  return welcome(
    `من ${brand} را در این مهارت همراهی می‌کنم و فقط کار همین مهارت را با دانش واقعی برند انجام می‌دهم.`,
  );
}
