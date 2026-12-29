import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type { OwnerNoteHistory } from "@/features/brand-owner-note/history-types";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { getIntakePageData } from "@/features/questionnaire/queries";
import { BrainKnowledgeWorkspace } from "@/features/brand-world/BrainKnowledgeWorkspace";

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
  if (generalBrainNeedsAccessKey(accessSummary)) {
    return (
      <BrandAccessKeyPrompt
        assignedBrain={accessSummary.brandName}
        email={user.email ?? profile.email}
      />
    );
  }

  const workspace = await getBrandBrainWorkspace(profile.id);
  const { t } = await getI18n();
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const [data, noteResult] = await Promise.all([
    getIntakePageData({ profileId: profile.id }),
    token && accessSummary.brandId ? backendFetch<OwnerNoteHistory>(`brands/${accessSummary.brandId}/owner-notes`, { token, headers: { "X-Brand-Id": accessSummary.brandId } }) : null,
  ]);
  const canEditNote = isPlatformOwnerProfile(profile) || ["brand_owner", "OWNER"].includes(accessSummary.membershipRole ?? "");
  const ownerNote = accessSummary.brandId && noteResult?.ok ? <BrandOwnerNoteEditor brandId={accessSummary.brandId} initialNote="" initialHistory={noteResult.data ?? undefined} canEdit={canEditNote} /> : <p>{t("note.saveFailed")}</p>;

  if (!workspace.readiness.isReady || !workspace.access || !workspace.agent) {
    return (
      <BrainKnowledgeWorkspace canEdit={canEditNote} brandName={accessSummary.brandName ?? "bextudio"} data={data} ownerNote={ownerNote} chat={<PageShell
        eyebrow={t("brain.eyebrow")}
        maxWidth="5xl"
        subtitle={t("brain.lockedLead")}
        title={t("brain.title")}
      >
        <BrainLockedState
          access={workspace.access}
          readiness={workspace.readiness}
        />
      </PageShell>} />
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
    <BrainKnowledgeWorkspace canEdit={canEditNote} brandName={workspace.access.brandName} data={data} ownerNote={ownerNote} chat={<BrainChat
        access={workspace.access}
        imageAspectRatio={configuredImageAspectRatio()}
        imageModel={configuredImageModel()}
        imageResolution={configuredImageResolution()}
        model={getBrandBrainModel()}
        runSummaries={runSummaries}
      />} />
  );
}
