import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { requirePlatformOwner } from "@/features/auth/queries";
import { NestCreateBrandForm } from "@/features/admin/brands/components/NestCreateBrandForm";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getI18n } from "@/lib/i18n/get-locale";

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
  ownerNote: string | null;
};

export default async function AdminBrandsPage() {
  const { user, profile } = await requirePlatformOwner("/admin/brands");
  const { t } = await getI18n();
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result = token
    ? await backendFetch<AdminBrand[]>("admin/brands?sortBy=createdAt&sortOrder=DESC&page=1&limit=100", { token })
    : null;
  const brands = result?.ok ? result.data ?? [] : [];

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">{t("admin.platformOwner")}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">{t("admin.addBrand")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("admin.addBrandLead")} {t("admin.signedInAs", { email: user.email ?? profile.email })}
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
                <Link
                  className="mt-1 inline-block text-[var(--bv-accent)] hover:underline"
                  href={`/admin/submissions?brandId=${encodeURIComponent(brand.id)}`}
                >
                  {t("admin.submissions")}
                </Link>
                <p className="text-muted-foreground">
                  {[brand.industry, brand.website, brand.status].filter(Boolean).join(" · ")}
                </p>
                {brand.ownerNote?.trim() ? (
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{brand.ownerNote}</p>
                ) : (
                  <p className="mt-2 text-muted-foreground">No brand owner note yet.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
