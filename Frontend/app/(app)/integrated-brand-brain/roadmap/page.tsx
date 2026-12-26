import type { Metadata } from "next";

import { BrandAccessKeyPrompt } from "@/components/app/BrandAccessKeyPrompt";
import { generalBrainNeedsAccessKey } from "@/features/access/access-summary";
import {
  getActiveMembershipBrain,
  getBrandAccessSummaryForProfile,
} from "@/features/access/queries";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { requireUserProfile } from "@/features/auth/queries";
import { getBrandBuildProgress } from "@/features/app/build-progress";
import { BrandBuildView } from "@/features/app/components/BrandBuildView";
import { getIntakePageData } from "@/features/questionnaire/queries";
import {
  canApproveIntakeRole,
  isIntakeSessionLocked,
} from "@/features/questionnaire/schemas";
import { ROUTES } from "@/lib/routes";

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

  const assignedVipSkills = accessSummary.brandId
    ? await listAssignedVipSkills(accessSummary.brandId).catch(() => [])
    : [];
  const askForAccessKey = generalBrainNeedsAccessKey(
    accessSummary,
    assignedVipSkills.length,
  );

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
    const intakeCompletion = intakeData?.completion ?? null;
    const intakeLocked = intakeData
      ? isIntakeSessionLocked(intakeData.session)
      : false;
    const intakeCanApprove = intakeData
      ? canApproveIntakeRole(intakeData.access.membershipRole)
      : false;

    return (
      <div style={{ color: "var(--bv-ink)" }}>
        <BrandBuildView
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
