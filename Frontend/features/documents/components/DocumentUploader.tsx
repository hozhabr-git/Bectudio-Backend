"use client";

import { useActionState } from "react";
import { UploadIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { DSCard, DSCardBody, DSCardHeader } from "@/components/ds/Card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { uploadDocumentAction } from "@/features/documents/actions";
import {
  defaultUploadVisibility,
  getUploadVisibilityOptions,
  initialDocumentUploadFormState,
} from "@/features/documents/schema";
import type { DocumentAccessContext } from "@/features/documents/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const VISIBILITY_KEYS: Record<string, MessageKey> = {
  OWNER_ONLY: "docs.ownerOnly",
  BRAND_TEAM: "docs.brandTeam",
  HELIO_INTERNAL: "docs.bextudio",
  CLIENT_REVIEW: "docs.clientReview",
  AGENT_VISIBLE: "docs.agentVisible",
};

export function DocumentUploader({ access }: { access: DocumentAccessContext }) {
  const { t } = useI18n();
  const [state, formAction] = useActionState(
    uploadDocumentAction,
    initialDocumentUploadFormState,
  );
  const visibilityOptions = getUploadVisibilityOptions(access.membershipRole);
  const defaultVisibility = defaultUploadVisibility(access.membershipRole);

  return (
    <DSCard>
      <DSCardHeader>
        <h2 className="ds-h2 flex items-center gap-2">
          <UploadIcon className="size-4" />
          {t("docs.upload")}
        </h2>
        <p className="ds-body mt-1">
          {t("docs.uploadLead", { brand: access.brandName })}
        </p>
      </DSCardHeader>
      <DSCardBody>
        <form action={formAction} className="grid gap-5">
          {state.status === "error" ? (
            <Alert variant="destructive">
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}
          {state.status === "success" ? (
            <Alert>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 md:grid-cols-[1fr_240px]">
            <div className="space-y-2">
              <Label htmlFor="file">{t("docs.document")}</Label>
              <Input
                accept=".pdf,.docx,.txt,.md,.markdown,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv"
                id="file"
                name="file"
                required
                type="file"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="visibility">{t("docs.visibility")}</Label>
              <Select defaultValue={defaultVisibility} name="visibility">
                <SelectTrigger id="visibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {visibilityOptions.map((visibility) => (
                    <SelectItem key={visibility} value={visibility}>
                      {t(VISIBILITY_KEYS[visibility] ?? "docs.visibility")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {access.membershipRole === "BRAND_SPECIALIST" ? (
            <p className="text-sm text-muted-foreground">
              {t("docs.specialistHint")}
            </p>
          ) : null}

          <div className="flex justify-end">
            <SubmitButton idleLabel={t("docs.upload")} pendingLabel={t("docs.uploading")} />
          </div>
        </form>
      </DSCardBody>
    </DSCard>
  );
}
