import type { Metadata } from "next";
import { cookies } from "next/headers";

import { PageShell } from "@/components/ds/PageShell";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { BrandOwnerNoteEditor } from "@/features/brand-owner-note/components/BrandOwnerNoteEditor";
import type { OwnerNoteHistory } from "@/features/brand-owner-note/history-types";
import { requireUserProfile } from "@/features/auth/queries";
import { isPlatformOwnerProfile } from "@/features/auth/roles";
import { ACCESS_COOKIE, backendFetch } from "@/lib/backend/api";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { translate } from "@/lib/i18n/translate";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Brand owner note",
};

export const dynamic = "force-dynamic";

export default async function BrandOwnerNotePage() {
  const { profile } = await requireUserProfile(ROUTES.brandOwnerNote);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const canEdit =
    isPlatformOwnerProfile(profile) ||
    access.membershipRole === "brand_owner" ||
    access.membershipRole === "OWNER";
  const token = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const result =
    token && access.brandId
      ? await backendFetch<OwnerNoteHistory>(`brands/${access.brandId}/owner-notes`, {
          token,
          headers: { "X-Brand-Id": access.brandId },
        })
      : null;
  const note = result?.ok ? result.data : null;
  const locale = await getRequestLocale();

  return (
    <PageShell
      eyebrow={translate(locale, "note.eyebrow")}
      subtitle={
        canEdit
          ? translate(locale, "note.editSubtitle")
          : translate(locale, "note.viewSubtitle")
      }
      title={translate(locale, "note.title")}
    >
      {access.brandId ? (
        <BrandOwnerNoteEditor
          brandId={access.brandId}
          canEdit={canEdit}
          initialNote=""
          initialHistory={note ?? undefined}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{translate(locale, "note.chooseBrand")}</p>
      )}
    </PageShell>
  );
}
