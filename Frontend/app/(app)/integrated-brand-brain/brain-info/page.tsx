import type { Metadata } from "next";
import { cookies } from "next/headers";

import { BrandAccessKeyPrompt } from "@/components/app/BrandAccessKeyPrompt";
import { PageShell } from "@/components/ds/PageShell";
import { generalBrainNeedsAccessKey } from "@/features/access/access-summary";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { BrainCanvasInfo } from "@/features/agents/brain/components/BrainCanvasInfo";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { requireUserProfile } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Brain info",
};

export const dynamic = "force-dynamic";

type Canvas = {
  id: string;
  name: string;
  parts: Array<{
    id: string;
    name: string;
    files: Array<{ id: string; fileName: string; mimeType: string; byteSize: number; hasText: boolean }>;
  }>;
};

export default async function BrainInfoPage() {
  const { user, profile } = await requireUserProfile(ROUTES.brainInfo);
  const { t } = await getI18n();
  const accessSummary = await getBrandAccessSummaryForProfile(profile.id);
  const assignedVipSkills = accessSummary.brandId
    ? await listAssignedVipSkills(accessSummary.brandId).catch(() => [])
    : [];
  if (generalBrainNeedsAccessKey(accessSummary, assignedVipSkills.length)) {
    return (
      <BrandAccessKeyPrompt
        assignedBrain={accessSummary.brandName}
        email={user.email ?? profile.email}
      />
    );
  }

  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const canvasResult =
    token && accessSummary.brandId
      ? await backendFetch<Canvas | null>(`brands/${accessSummary.brandId}/brain/canvas`, {
          token,
          headers: { "X-Brand-Id": accessSummary.brandId },
        })
      : null;
  const canvas = canvasResult?.ok ? canvasResult.data : null;

  return (
    <PageShell
      eyebrow={t("brain.eyebrow")}
      maxWidth="5xl"
      subtitle={t("brain.infoLead")}
      title={t("brain.infoTitle")}
    >
      {accessSummary.brandId ? (
        <BrainCanvasInfo brandId={accessSummary.brandId} canvas={canvas} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("brain.chooseBrand")}</p>
      )}
    </PageShell>
  );
}
