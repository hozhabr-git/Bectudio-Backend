import type { Metadata } from "next";
import { cookies } from "next/headers";

import { requirePlatformOwner } from "@/features/auth/queries";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getI18n } from "@/lib/i18n/get-locale";

export const metadata: Metadata = {
  title: "Brand owner note",
};

export const dynamic = "force-dynamic";

type AdminBrand = {
  id: string;
  name: string;
  ownerNote: string | null;
  ownerNoteUpdatedAt: string | null;
};

export default async function AdminBrandOwnerNotePage() {
  await requirePlatformOwner("/admin/brand-owner-note");
  const { locale, t } = await getI18n();
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result = token
    ? await backendFetch<AdminBrand[]>("admin/brands?sortBy=name&sortOrder=ASC&page=1&limit=100", { token })
    : null;
  const brands = result?.ok ? result.data ?? [] : [];

  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">{t("admin.platformOwner")}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">{t("admin.ownerNote")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("admin.ownerNoteLead")}
          </p>
        </div>

        {brands.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            {t("admin.noBrands")}
          </p>
        ) : (
          <ul className="space-y-4">
            {brands.map((brand) => (
              <li className="rounded-xl border border-border px-4 py-4" key={brand.id}>
                <p className="font-medium">{brand.name}</p>
                {brand.ownerNoteUpdatedAt ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("admin.updated", { date: new Date(brand.ownerNoteUpdatedAt).toLocaleString(locale === "fa" ? "fa-IR" : "en") })}
                  </p>
                ) : null}
                {brand.ownerNote?.trim() ? (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{brand.ownerNote}</p>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">{t("admin.noOwnerNote")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
