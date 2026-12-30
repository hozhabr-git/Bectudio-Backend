import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PageShell } from "@/components/ds/PageShell";
import { TeamDesk } from "@/features/admin/team/TeamDesk";
import { assignableUserAgentDefinitions } from "@/features/agents/catalog/schema";
import { requireUserProfile } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Invite Member",
};

export const dynamic = "force-dynamic";

type OwnedBrand = { id: string; name: string; membershipRole?: string | null };

export default async function InvitationsPage() {
  const { user, profile } = await requireUserProfile(ROUTES.invitations);
  const { t } = await getI18n();
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result = token
    ? await backendFetch<OwnedBrand[]>("me/brands?sortBy=name&sortOrder=ASC&page=1&limit=50", { token })
    : null;
  const brands = (result?.ok ? result.data ?? [] : []).filter(
    (brand) => brand.membershipRole === "brand_owner" || brand.membershipRole === "OWNER",
  );

  if (brands.length === 0) {
    redirect("/home");
  }

  return (
    <PageShell
      eyebrow={t("team.eyebrow")}
      subtitle={t("team.subtitle")}
      title={t("nav.addMember")}
    >
      <p className="text-sm text-muted-foreground">{t("admin.signedInAs", { email: user.email ?? profile.email })}</p>
      <TeamDesk
        agents={assignableUserAgentDefinitions()}
        brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
      />
    </PageShell>
  );
}
