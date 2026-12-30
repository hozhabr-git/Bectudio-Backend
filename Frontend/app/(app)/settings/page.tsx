import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LanguageSwitcher } from "@/components/app/LanguageSwitcher";
import { DSCard, DSCardHeader } from "@/components/ds/Card";
import { PageShell } from "@/components/ds/PageShell";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { translate } from "@/lib/i18n/translate";
import { BrandProviderKeys } from "@/features/provider-settings/BrandProviderKeys";
import { listBrandProviderSettings, getBrandGuestSetting } from "@/features/provider-settings/store";

export const metadata: Metadata = {
  title: "Settings",
};

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { profile } = await requireUserProfile("/settings");
  const summary = await getBrandAccessSummaryForProfile(profile.id);
  const locale = await getRequestLocale();

  if (summary.status !== "ACTIVE_ACCESS") {
    redirect("/home");
  }
  const canManageKeys = ["OWNER", "brand_owner"].includes(summary.membershipRole ?? "");
  const providers = canManageKeys && summary.brandId
    ? (await listBrandProviderSettings(summary.brandId)).filter(provider => provider.enabled || provider.configured)
    : [];
  const isGuest = canManageKeys && summary.brandId ? await getBrandGuestSetting(summary.brandId) : false;

  return (
    <PageShell
      eyebrow={translate(locale, "settings.eyebrow")}
      subtitle={translate(locale, "settings.subtitle")}
      title={translate(locale, "settings.title")}
    >
      <DSCard>
        <DSCardHeader>
          <h2 className="ds-h2">{translate(locale, "settings.languageTitle")}</h2>
          <p className="ds-body mt-1">
            {translate(locale, "settings.languageBody")}
          </p>
          <div className="mt-4">
            <LanguageSwitcher />
          </div>
        </DSCardHeader>
      </DSCard>
      {canManageKeys && summary.brandId && <BrandProviderKeys brandId={summary.brandId} brandName={summary.brandName ?? ""} providers={providers} isGuest={isGuest} />}
    </PageShell>
  );
}
