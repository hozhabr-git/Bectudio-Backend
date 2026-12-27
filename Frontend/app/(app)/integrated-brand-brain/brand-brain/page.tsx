import type { Metadata } from "next";

import { BrandAccessKeyPrompt } from "@/components/app/BrandAccessKeyPrompt";
import { PageShell } from "@/components/ds/PageShell";
import { generalBrainNeedsAccessKey } from "@/features/access/access-summary";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { BrainChat } from "@/features/agents/brain/components/BrainChat";
import { BrainLockedState } from "@/features/agents/brain/components/BrainLockedState";
import { getBrandBrainModel } from "@/features/agents/brain/llm";
import {
  getBrandBrainRunSummaries,
  getBrandBrainWorkspace,
} from "@/features/agents/brain/queries";
import { configuredImageAspectRatio, configuredImageResolution } from "@/features/agents/runs/image-format";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { requireUserProfile } from "@/features/auth/queries";
import { configuredImageModel } from "@/lib/image/config";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Brand Brain",
};

export const dynamic = "force-dynamic";

export default async function BrandBrainPage() {
  const { user, profile } = await requireUserProfile(ROUTES.brainBrand);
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

  const workspace = await getBrandBrainWorkspace(profile.id);
  const { t } = await getI18n();

  if (!workspace.readiness.isReady || !workspace.access || !workspace.agent) {
    return (
      <PageShell
        eyebrow={t("brain.eyebrow")}
        maxWidth="5xl"
        subtitle={t("brain.lockedLead")}
        title={t("brain.title")}
      >
        <BrainLockedState
          access={workspace.access}
          readiness={workspace.readiness}
        />
      </PageShell>
    );
  }

  // Fresh visits always open a clean New Chat. Past conversations live in the
  // sidebar and are loaded on demand when a session is clicked, so we only need
  // the session summaries here — not a merged dump of every run.
  const runSummaries = await getBrandBrainRunSummaries({
    brandId: workspace.access.brandId,
    agentId: workspace.agent.id,
    userId: profile.id,
  });

  return (
    <BrainChat
      access={workspace.access}
      imageAspectRatio={configuredImageAspectRatio()}
      imageModel={configuredImageModel()}
      imageResolution={configuredImageResolution()}
      model={getBrandBrainModel()}
      runSummaries={runSummaries}
    />
  );
}
