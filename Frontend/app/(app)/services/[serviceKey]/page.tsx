import { getStudioVisibility } from "@/features/agents/studio-queries";
import { serviceStudios, studioVisible } from "@/features/agents/studio-visibility";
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
import { MetaverseWorkspace } from "@/features/brand-world/MetaverseWorkspace";
import { ContentCalendar } from "@/features/brand-world/ContentCalendar";
import referenceContent from "@/assets/nazari/world-content.json";

const clientServices: Record<string, MessageKey> = {
  "social-networks": "nav.socialNetworks",
  architecture: "nav.architecture",
  metaverse: "nav.metaverse",
  "content-calendar": "nav.contentCalendar",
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

  const { profile } = await requireUserProfile(`/services/${serviceKey}`);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  const studio = serviceStudios.find(item => item.slug === serviceKey);
  if (!access.brandId || (studio && !studioVisible(await getStudioVisibility(access.brandId), studio.key))) redirect(ROUTES.home);
  const { t } = await getI18n();
  if (serviceKey === "metaverse" || serviceKey === "content-calendar") {
    const nazari = access.status === "ACTIVE_ACCESS" && access.brandId === (process.env.NAZARI_BRAND_ID || "861253a7-14f3-4c8b-b742-a851b3278ede");
    return serviceKey === "metaverse"
      ? <MetaverseWorkspace brandName={access.brandName ?? "bextudio"} destinations={nazari ? referenceContent.destinations : []} />
      : <ContentCalendar entries={nazari ? referenceContent.calendar : []} />;
  }
  if (serviceKey === "architecture") {
    const query = await searchParams;
    return <BrandWorld brandName={access.brandName ?? "bextudio"} initialKind={query.view === "characters" ? "character" : "place"} />;
  }

  if (serviceKey === "social-networks") {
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
