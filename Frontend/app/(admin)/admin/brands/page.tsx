import type { Metadata } from "next";
import { cookies } from "next/headers";

import { requirePlatformOwner } from "@/features/auth/queries";
import { NestCreateBrandForm } from "@/features/admin/brands/components/NestCreateBrandForm";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";

export const metadata: Metadata = {
  title: "Add brand",
};

export const dynamic = "force-dynamic";

type AdminBrand = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  status: string;
  createdAt: string;
};

export default async function AdminBrandsPage() {
  const { user, profile } = await requirePlatformOwner("/admin/brands");
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result = token
    ? await backendFetch<AdminBrand[]>("admin/brands?sortBy=createdAt&sortOrder=DESC&page=1&limit=100", { token })
    : null;
  const brands = result?.ok ? result.data ?? [] : [];

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">Platform owner</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">Add brand</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a brand, then assign its owner from Add member. Signed in as {user.email ?? profile.email}.
          </p>
        </div>

        <NestCreateBrandForm />

        {brands.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            No brands yet. Create the first one above.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {brands.map((brand) => (
              <li className="px-4 py-3 text-sm" key={brand.id}>
                <p className="font-medium">{brand.name}</p>
                <p className="text-muted-foreground">
                  {[brand.industry, brand.website, brand.status].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
