"use client";

import { BrainIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DSCard, DSCardBody, DSCardHeader } from "@/components/ds/Card";
import type {
  BrandBrainAccess,
  BrandBrainReadiness,
} from "@/features/agents/brain/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const READINESS_MESSAGE: Record<BrandBrainReadiness["status"], MessageKey> = {
  NO_ACTIVE_ACCESS: "brain.readyNoAccess",
  ROLE_NOT_ALLOWED: "brain.readyRole",
  AGENT_UNAVAILABLE: "brain.readyAgent",
  KNOWLEDGE_BASE_NOT_SYNCED: "brain.readySync",
  NO_SYNCED_FILES: "brain.readyFiles",
  READY: "brain.ready",
};

const READINESS_LABEL: Record<BrandBrainReadiness["status"], MessageKey> = {
  NO_ACTIVE_ACCESS: "brain.labelNoAccess",
  ROLE_NOT_ALLOWED: "brain.labelRole",
  AGENT_UNAVAILABLE: "brain.labelAgent",
  KNOWLEDGE_BASE_NOT_SYNCED: "brain.labelSync",
  NO_SYNCED_FILES: "brain.labelFiles",
  READY: "brain.labelReady",
};

export function BrainLockedState({
  access,
  readiness,
}: {
  access: BrandBrainAccess | null;
  readiness: BrandBrainReadiness;
}) {
  const { t } = useI18n();

  return (
    <DSCard>
      <DSCardHeader>
        <h2 className="ds-h2 flex items-center gap-2">
          <BrainIcon className="size-5" />
          {t("brain.lockedTitle")}
        </h2>
        <p className="ds-body mt-1">
          {t("brain.lockedBody")}
        </p>
      </DSCardHeader>
      <DSCardBody className="space-y-4">
        <Alert>
          <AlertTitle>{t("brain.readiness")}</AlertTitle>
          <AlertDescription>{t(READINESS_MESSAGE[readiness.status])}</AlertDescription>
        </Alert>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[var(--bv-ink-3)] text-xs">{t("brain.brand")}</dt>
            <dd className="mt-0.5 font-medium">
              {access?.brandName ?? t("brain.notActive")}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--bv-ink-3)] text-xs">{t("brain.knowledgeBase")}</dt>
            <dd className="mt-0.5 font-medium">
              {t(READINESS_LABEL[readiness.status])}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--bv-ink-3)] text-xs">{t("brain.syncedFiles")}</dt>
            <dd className="mt-0.5 font-medium">{readiness.syncedFileCount}</dd>
          </div>
        </dl>
      </DSCardBody>
    </DSCard>
  );
}
