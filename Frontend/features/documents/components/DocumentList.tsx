"use client";

import { CheckCircleIcon, DownloadIcon, FileIcon, ShieldCheckIcon, ShieldXIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DSCard, DSCardBody, DSCardHeader } from "@/components/ds/Card";
import {
  approveSpecialistDocumentAction,
  createSignedDownloadUrlAction,
  rejectSpecialistDocumentAction,
} from "@/features/documents/actions";
import {
  canDownloadDocument,
  canReviewSpecialistDocument,
} from "@/features/documents/schema";
import type {
  BrandDocumentRecord,
  DocumentAccessContext,
} from "@/features/documents/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";

function formatSize(
  sizeBytes: number | null,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
) {
  if (!sizeBytes || sizeBytes <= 0) {
    return t("docs.unknownSize");
  }

  if (sizeBytes < 1024 * 1024) {
    return `${Math.round(sizeBytes / 1024)} KB`;
  }

  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(
  value: string | null,
  locale: string,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
) {
  if (!value) {
    return t("docs.unknownDate");
  }

  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function DocumentList({
  access,
  files,
  profileId,
}: {
  access: DocumentAccessContext;
  files: BrandDocumentRecord[];
  profileId: string;
}) {
  const { locale, t } = useI18n();
  if (files.length === 0) {
    return (
      <DSCard tone="soft">
        <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <div
            className="flex size-14 items-center justify-center rounded-2xl"
            style={{
              background: "var(--bv-brand-tint-16)",
              color: "var(--bv-brand-deep)",
              boxShadow: "0 0 0 1px var(--bv-brand-tint-16)",
            }}
          >
            <FileIcon className="size-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="ds-h3">{t("docs.emptyTitle")}</h2>
            <p className="ds-body max-w-md mx-auto">
              {t("docs.emptyBody")}
            </p>
          </div>
        </div>
      </DSCard>
    );
  }

  return (
    <DSCard>
      <DSCardHeader>
        <h2 className="ds-h2">{t("docs.listTitle")}</h2>
        <p className="ds-body mt-1">
          {t("docs.listLead")}
        </p>
      </DSCardHeader>
      <DSCardBody className="space-y-4">
        {files.map((file) => {
          const canDownload = canDownloadDocument({
            file,
            role: access.membershipRole,
            profileId,
          });
          const canReview = canReviewSpecialistDocument({
            file,
            role: access.membershipRole,
          });

          return (
            <div
              className="grid gap-4 rounded-[14px] border p-4 md:grid-cols-[1fr_auto]"
              key={file.id}
              style={{ borderColor: "var(--bv-line)", background: "var(--bv-card-soft)" }}
            >
              <div className="min-w-0 space-y-2">
                <div>
                  <h3 className="truncate text-sm font-medium">
                    {file.originalName}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatSize(file.sizeBytes, t)} | {t("docs.uploadedBy", { date: formatDate(file.createdAt, locale, t) })}
                  </p>
                </div>
                {file.approvedAt ? (
                  <p className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                    <CheckCircleIcon className="size-3.5" />
                    {t("docs.approved", { date: formatDate(file.approvedAt, locale, t) })}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-start gap-2 md:justify-end">
                {canDownload ? (
                  <form action={createSignedDownloadUrlAction}>
                    <input name="file_id" type="hidden" value={file.id} />
                    <Button type="submit" variant="outline">
                      <DownloadIcon className="size-4" />
                      {t("docs.download")}
                    </Button>
                  </form>
                ) : null}

                {canReview ? (
                  <>
                    <form action={approveSpecialistDocumentAction}>
                      <input name="file_id" type="hidden" value={file.id} />
                      <Button type="submit" variant="outline">
                        <ShieldCheckIcon className="size-4" />
                        {t("docs.approve")}
                      </Button>
                    </form>
                    <form action={rejectSpecialistDocumentAction}>
                      <input name="file_id" type="hidden" value={file.id} />
                      <Button type="submit" variant="destructive">
                        <ShieldXIcon className="size-4" />
                        {t("docs.reject")}
                      </Button>
                    </form>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </DSCardBody>
    </DSCard>
  );
}
