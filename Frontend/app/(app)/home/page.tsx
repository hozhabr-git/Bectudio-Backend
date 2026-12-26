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
import { AppLanding } from "@/features/app/components/AppLanding";
import { requireUserProfile } from "@/features/auth/queries";
import { resolveCampaignStudioNavigationAccess } from "@/features/campaign-studio/access";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Home",
};

export const dynamic = "force-dynamic";

function SignOutButton() {
  return (
    <SignOutForm>
      <Button type="submit" variant="outline">
        Sign out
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
    return <AppLanding workspace={workspace} />;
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
