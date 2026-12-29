import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type { OwnerNoteHistory } from "@/features/brand-owner-note/history-types";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { BrandOwnerNoteLink } from "@/components/app/BrandOwnerNoteLink";

import { BrandAccessKeyPrompt } from "@/components/app/BrandAccessKeyPrompt";
import { generalBrainNeedsAccessKey } from "@/features/access/access-summary";
import {
  getActiveMembershipBrain,
  getBrandAccessSummaryForProfile,
} from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { getBrandBuildProgress } from "@/features/app/build-progress";
import { BrandBuildView } from "@/features/app/components/BrandBuildView";
import { getIntakePageData } from "@/features/questionnaire/queries";
import {
  canApproveIntakeRole,
  isIntakeSessionLocked,
} from "@/features/questionnaire/schemas";
import { ROUTES } from "@/lib/routes";
import { BrandWorldBanner } from "@/features/brand-world/BrandWorld";

export const metadata: Metadata = {
  title: "Roadmap",
};

export const dynamic = "force-dynamic";

export default async function BrandBrainRoadmapPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { user, profile } = await requireUserProfile(ROUTES.brainRoadmap);
  const accessSummary = await getBrandAccessSummaryForProfile(profile.id);
  const email = user.email ?? profile.email;
  const params = await searchParams;
  const initialRawKey =
    typeof params.key === "string" ? params.key.trim() : "";

  const askForAccessKey = generalBrainNeedsAccessKey(accessSummary);

  if (
    !askForAccessKey &&
    accessSummary.status === "ACTIVE_ACCESS" &&
    accessSummary.brandId &&
    accessSummary.brandName
  ) {
    const intakeDataPromise = getIntakePageData({ profileId: profile.id });
    const [buildProgress, intakeData] = await Promise.all([
      getBrandBuildProgress(accessSummary.brandId, accessSummary.brandName, {
        intakeData: intakeDataPromise,
      }),
      intakeDataPromise,
    ]);

    const intakeSessionId = intakeData?.session.id ?? null;
    const token = (await cookies()).get(ACCESS_COOKIE)?.value;
    const noteResult = token ? await backendFetch<OwnerNoteHistory>(`brands/${accessSummary.brandId}/owner-notes`, { token }) : null;
    const canEditNote = isPlatformOwnerProfile(profile) || ["brand_owner", "OWNER"].includes(accessSummary.membershipRole ?? "");
    const intakeCompletion = intakeData?.completion ?? null;
    const intakeLocked = intakeData
      ? isIntakeSessionLocked(intakeData.session)
      : false;
    const intakeCanApprove = intakeData
      ? canApproveIntakeRole(intakeData.access.membershipRole)
      : false;

    return (
      <div style={{ color: "var(--bv-ink)" }}>
        <div className="bw-page !pb-0"><BrandWorldBanner brandName={accessSummary.brandName} /></div>
        <div className="ds-page-gutter pt-4"><BrandOwnerNoteLink /></div>
        <BrandBuildView
          ownerNoteSlot={<BrandOwnerNoteEditor brandId={accessSummary.brandId} initialNote="" initialHistory={noteResult?.ok ? noteResult.data ?? undefined : undefined} canEdit={canEditNote && Boolean(noteResult?.ok)} />}
          intakeCanApprove={intakeCanApprove}
          intakeCompletion={intakeLocked ? null : intakeCompletion}
          intakeSessionId={intakeLocked ? null : intakeSessionId}
          progress={buildProgress}
        />
      </div>
    );
  }

  return (
    <BrandAccessKeyPrompt
      assignedBrain={
        accessSummary.brandName ??
        (await getActiveMembershipBrain(profile.id))?.name
      }
      email={email}
      initialRawKey={initialRawKey}
    />
  );
}
