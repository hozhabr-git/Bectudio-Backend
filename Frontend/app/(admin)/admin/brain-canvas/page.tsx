import type { Metadata } from "next";
import { cookies } from "next/headers";

import { BrainCanvasBuilder } from "@/features/admin/brain-canvas/BrainCanvasBuilder";
import { requirePlatformOwner } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

export const metadata: Metadata = { title: "Brain and canvas builder" };
export const dynamic = "force-dynamic";

type AdminBrand = { id: string; name: string };

export default async function AdminBrainCanvasPage() {
  const { user, profile } = await requirePlatformOwner("/admin/brain-canvas");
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
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">Brain and canvas builder</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Choose a canvas part and upload a file, assign the canvas to brands, then name a new brain canvas at the bottom. Signed in as{" "}
            {user.email ?? profile.email}.
          </p>
        </div>
        <BrainCanvasBuilder brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))} />
      </section>
    </main>
  );
}
