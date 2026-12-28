import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { InactiveAppState } from "@/components/app/InactiveAppState";
import { Button } from "@/components/ui/button";
import { SignOutForm } from "@/features/auth/components/SignOutForm";
import {
  getActiveMembershipBrain,
  getActiveMembershipBrandId,
  getBrandAccessSummaryForProfile,
} from "@/features/access/queries";
import { getAgentCatalogWorkspace } from "@/features/agents/catalog/queries";
import { BrandBrainHub } from "@/features/brand-world/BrandBrainHub";
import { getIntakePageData } from "@/features/questionnaire/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { resolveCampaignStudioNavigationAccess } from "@/features/campaign-studio/access";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Home",
};

export const dynamic = "force-dynamic";

async function SignOutButton() {
  const { t } = await getI18n();
  return (
    <SignOutForm>
      <Button type="submit" variant="outline">
        {t("common.signOut")}
      </Button>
    </SignOutForm>
  );
}

export default async function HomePage() {
  const { user, profile } = await requireUserProfile("/home");
  const accessSummary = await getBrandAccessSummaryForProfile(profile.id);
  const assignedBrain =
    accessSummary.brandId && accessSummary.brandName
      ? { id: accessSummary.brandId, name: accessSummary.brandName }
      : await getActiveMembershipBrain(profile.id);

  if (isDevelopmentUserBrand(assignedBrain?.name ?? accessSummary.brandName)) {
    redirect(ROUTES.pluginMaker);
  }

  const workspace = await getAgentCatalogWorkspace(profile.id).catch(() => null);

  if (workspace) {
    const data = await getIntakePageData({ profileId: profile.id });
    return <BrandBrainHub workspace={workspace} data={data} />;
  }

  const projectAccess = await resolveCampaignStudioNavigationAccess({
    profile,
    brandId:
      accessSummary.brandId ??
      assignedBrain?.id ??
      (await getActiveMembershipBrandId(profile.id)),
  });

  if (projectAccess) {
    redirect(ROUTES.campaignStudio);
  }

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-4xl">
        <InactiveAppState
          assignedBrain={assignedBrain?.name}
          email={user.email ?? profile.email}
          signOutAction={<SignOutButton />}
        />
      </section>
    </main>
  );
}
