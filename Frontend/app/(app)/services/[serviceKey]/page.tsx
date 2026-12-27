import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { DSCard, DSCardBody } from "@/components/ds/Card";
import { PageShell } from "@/components/ds/PageShell";
import { getI18n } from "@/lib/i18n/get-locale";
import type { MessageKey } from "@/lib/i18n/messages";
import { ROUTES } from "@/lib/routes";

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
}: {
  params: Promise<{ serviceKey: string }>;
}) {
  const { serviceKey } = await params;
  const titleKey = clientServices[serviceKey];

  if (!titleKey) {
    redirect(ROUTES.home);
  }

  const { t } = await getI18n();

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
