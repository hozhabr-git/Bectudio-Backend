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
import type { BrandOwnerNote } from "@/features/brand-owner-note/types";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { resolveCampaignStudioNavigationAccess } from "@/features/campaign-studio/access";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";
import { cookies } from "next/headers";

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
    const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
    const noteResult =
      token && accessSummary.brandId
        ? await backendFetch<BrandOwnerNote>(`brands/${accessSummary.brandId}/owner-note`, {
            token,
            headers: { "X-Brand-Id": accessSummary.brandId },
          })
        : null;
    const canEditOwnerNote =
      isPlatformOwnerProfile(profile) ||
      accessSummary.membershipRole === "brand_owner" ||
      accessSummary.membershipRole === "OWNER";
    return (
      <AppLanding
        canEditOwnerNote={canEditOwnerNote}
        ownerNote={noteResult?.ok ? noteResult.data?.note ?? null : null}
        workspace={workspace}
      />
    );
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
