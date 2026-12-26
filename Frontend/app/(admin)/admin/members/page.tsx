import type { Metadata } from "next";
import { cookies } from "next/headers";

import { TeamDesk } from "@/features/admin/team/TeamDesk";
import { assignableUserAgentDefinitions } from "@/features/agents/catalog/schema";
import { requirePlatformOwner } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

export const metadata: Metadata = { title: "Add member" };
export const dynamic = "force-dynamic";

type AdminBrand = { id: string; name: string };

export default async function AdminMembersPage() {
  const { user, profile } = await requirePlatformOwner("/admin/members");
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result = token
    ? await backendFetch<AdminBrand[]>("admin/brands?sortBy=name&sortOrder=ASC&page=1&limit=100", { token })
    : null;
  const brands = result?.ok ? result.data ?? [] : [];

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">Platform owner</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">Add member</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Choose a brand, then add a brand owner or a sub user with a username and password, or send an email link.
            Signed in as {user.email ?? profile.email}.
          </p>
        </div>
        {brands.length === 0 ? (
          <p className="text-sm text-muted-foreground">Create a brand before adding members.</p>
        ) : (
          <TeamDesk
            agents={assignableUserAgentDefinitions()}
            allowOwnerRole
            brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
          />
        )}
      </section>
    </main>
  );
}
