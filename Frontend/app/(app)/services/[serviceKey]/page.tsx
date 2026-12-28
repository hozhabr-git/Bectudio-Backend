import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { DSCard, DSCardBody } from "@/components/ds/Card";
import { PageShell } from "@/components/ds/PageShell";
import { getI18n } from "@/lib/i18n/get-locale";
import type { MessageKey } from "@/lib/i18n/messages";
import { ROUTES } from "@/lib/routes";
import { requireUserProfile } from "@/features/auth/queries";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { BrandWorld } from "@/features/brand-world/BrandWorld";
import { BrandWorldBanner } from "@/features/brand-world/BrandWorld";
import { BrandVideoGallery } from "@/features/brand-world/BrandVideoGallery";

const clientServices: Record<string, MessageKey> = {
  "social-networks": "nav.socialNetworks",
  architecture: "nav.architecture",
  metaverse: "nav.metaverse",
};

export const metadata: Metadata = {
  title: "Bextudio Service",
};

export default async function ClientServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ serviceKey: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { serviceKey } = await params;
  const titleKey = clientServices[serviceKey];

  if (!titleKey) {
    redirect(ROUTES.home);
  }

  const { t } = await getI18n();
  if (serviceKey === "architecture" || serviceKey === "metaverse") {
    const { profile } = await requireUserProfile(`/services/${serviceKey}`);
    const access = await getBrandAccessSummaryForProfile(profile.id);
    const query = await searchParams;
    return <BrandWorld brandName={access.brandName ?? "bextudio"} initialKind={query.view === "characters" ? "character" : "place"} />;
  }

  if (serviceKey === "social-networks") {
    const { profile } = await requireUserProfile(`/services/${serviceKey}`);
    const access = await getBrandAccessSummaryForProfile(profile.id);
    const brandName = access.brandName ?? "bextudio";
    return <div className="bw-page"><BrandWorldBanner brandName={brandName} /><div className="bw-section-heading"><h2>{t(titleKey)}</h2><p>{t("service.preparing")}</p></div><BrandVideoGallery brandName={brandName} category="film" /></div>;
  }

  return (
    <PageShell
      eyebrow={t("service.eyebrow")}
      subtitle={t("service.preparing")}
      title={t(titleKey)}
    >
      <DSCard>
        <DSCardBody className="flex justify-end">
          <Button asChild variant="outline">
            <Link href={ROUTES.home}>{t("service.backHome")}</Link>
          </Button>
        </DSCardBody>
      </DSCard>
    </PageShell>
  );
}
