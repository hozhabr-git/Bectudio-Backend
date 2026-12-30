"use client";

import { BrainIcon, Building2Icon, DatabaseIcon, FilesIcon, LockKeyholeIcon } from "lucide-react";

import { DSCard } from "@/components/ds/Card";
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
  const { t, dir, locale } = useI18n();
  const facts = [
    { label: t("brain.brand"), value: access?.brandName ?? t("brain.notActive"), Icon: Building2Icon, brand: true },
    { label: t("brain.knowledgeBase"), value: t(READINESS_LABEL[readiness.status]), Icon: DatabaseIcon },
    { label: t("brain.syncedFiles"), value: readiness.syncedFileCount.toLocaleString(locale === "fa" ? "fa-IR" : "en-US"), Icon: FilesIcon },
  ];

  return (
    <DSCard
      dir={dir}
      data-brain-locked
      className="text-start text-foreground"
      style={{ background: "var(--background)", borderColor: "var(--border)", boxShadow: "none" }}
    >
      <div className="space-y-6 p-5 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl border border-primary/15 bg-primary/5 text-primary sm:size-16">
            <BrainIcon className="size-7 sm:size-8" strokeWidth={1.5} aria-hidden="true" />
            <span className="absolute -bottom-1 -end-1 rounded-full border border-border bg-background p-1.5 text-muted-foreground"><LockKeyholeIcon className="size-3" aria-hidden="true" /></span>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{t("brain.eyebrow")}</p>
            <h2 className="text-xl font-semibold leading-8 sm:text-2xl">{t("brain.lockedTitle")}</h2>
            <p className="max-w-2xl text-sm leading-7 text-muted-foreground">{t(READINESS_MESSAGE[readiness.status])}</p>
          </div>
        </div>
        <section aria-label={t("brain.readiness")} className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            {t("brain.readiness")}
          </div>
          <dl className="grid gap-3 lg:grid-cols-3">
            {facts.map(({ label, value, Icon, brand }) => (
              <div key={label} className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-muted/30 p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground"><Icon className="size-4" strokeWidth={1.5} aria-hidden="true" /></span>
                <div className="min-w-0 space-y-2">
                  <dt className="text-xs leading-5 text-muted-foreground">{label}</dt>
                  <dd className="break-words text-sm font-medium leading-6">{brand ? <bdi>{value}</bdi> : value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </DSCard>
  );
}
