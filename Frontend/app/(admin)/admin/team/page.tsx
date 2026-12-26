import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { TeamDesk } from "@/features/admin/team/TeamDesk";
import { assignableUserAgentDefinitions } from "@/features/agents/catalog/schema";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

export const metadata: Metadata = { title: "Team" };
export const dynamic = "force-dynamic";

type OwnedBrand = { id: string; name: string; membershipRole?: string | null };

export default async function AdminTeamPage() {
  const { user, profile } = await requireUserProfile("/admin/team");
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const platformOwner = isPlatformOwnerProfile(profile);
  const result = token
    ? await backendFetch<OwnedBrand[]>(
        platformOwner
          ? "admin/brands?sortBy=name&sortOrder=ASC&page=1&limit=100"
          : "me/brands?sortBy=name&sortOrder=ASC&page=1&limit=50",
        { token },
      )
    : null;
  const brands = (result?.ok ? result.data ?? [] : []).filter((brand) =>
    platformOwner ? true : brand.membershipRole === "brand_owner" || brand.membershipRole === "OWNER",
  );
  if (!platformOwner && brands.length === 0) redirect("/home");

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">Brand owner</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">Team</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a username and password with no license key, or send a license-key link and choose the skills that
            appear in their navigation. Signed in as {user.email ?? profile.email}.
          </p>
        </div>
        <TeamDesk agents={assignableUserAgentDefinitions()} brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))} />
      </section>
    </main>
  );
}
