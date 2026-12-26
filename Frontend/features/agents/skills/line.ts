import { brandHostSlug } from "@/features/tenant/host";

export type SkillLine = "general" | "vip";

export function selectSkillLine({
  tenantSlug,
  brandName,
  assigned,
  generalPrompt,
  vipPrompt,
}: {
  tenantSlug: string | null;
  brandName: string;
  assigned: boolean;
  generalPrompt: string;
  vipPrompt: string;
}): { line: SkillLine; prompt: string } {
  const host = brandHostSlug(brandName);
  const vip = vipPrompt.trim();
  if (assigned && vip && tenantSlug && host && tenantSlug === host) {
    return { line: "vip", prompt: vip };
  }
  return { line: "general", prompt: generalPrompt };
}
