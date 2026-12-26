"use client";

import { useActionState, useRef, useState } from "react";
import { FileTextIcon, UploadIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { uploadCampaignPilotDocumentAction } from "@/features/campaign-studio/actions";
import { initialCampaignDocumentUploadFormState } from "@/features/campaign-studio/document-upload-form-state";

const maxCampaignDocumentPdfBytes = 10 * 1024 * 1024;

function fileValidationMessage(file: File | null) {
  if (!file || file.size <= 0) {
    return "Choose a PDF file to upload.";
  }

  if (file.size > maxCampaignDocumentPdfBytes) {
    return "PDF must be 10 MB or smaller.";
  }

  if (
    !file.name.toLowerCase().endsWith(".pdf") ||
    file.type.toLowerCase() !== "application/pdf"
  ) {
    return "Choose a valid PDF file.";
  }

  return null;
}

export function CampaignDocumentUploadForm({
  campaignId,
  documentSlug,
  expectedCurrentVersionId = null,
  helpText,
  mode = "initial",
  onCancel,
  submitLabel: submitLabelOverride,
}: {
  campaignId: string;
  documentSlug: string;
  expectedCurrentVersionId?: string | null;
  helpText?: string;
  mode?: "initial" | "replacement";
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState(
    uploadCampaignPilotDocumentAction,
    initialCampaignDocumentUploadFormState,
  );
  const [clientError, setClientError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputId = `campaign-document-${documentSlug}-${mode}`;
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const submitLabel =
    submitLabelOverride ??
    (mode === "replacement" ? "Upload updated version" : "Upload PDF");
  const errorMessage = clientError ?? state.message;

  return (
    <form
      action={formAction}
      className="flex w-full flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        if (isSubmitting) {
          event.preventDefault();
          return;
        }

        const validationMessage = fileValidationMessage(
          fileInputRef.current?.files?.[0] ?? null,
        );
        if (validationMessage) {
          event.preventDefault();
          setClientError(validationMessage);
          return;
        }

        setClientError(null);
        setIsSubmitting(true);
      }}
    >
      <input name="campaign_id" type="hidden" value={campaignId} />
      <input name="document_slug" type="hidden" value={documentSlug} />
      <input
        name="expected_current_version_id"
        type="hidden"
        value={expectedCurrentVersionId ?? ""}
      />

      <div className="space-y-2">
        <div className="rounded-lg border border-dashed border-border/80 bg-background/40 p-3 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <Label className="sr-only" htmlFor={inputId}>
            PDF file
          </Label>
          <Input
            accept=".pdf,application/pdf"
            aria-describedby={errorMessage ? `${helpId} ${errorId}` : helpId}
            className="sr-only"
            id={inputId}
            name="file"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              setSelectedFileName(file?.name ?? null);
              setClientError(fileValidationMessage(file));
              setIsSubmitting(false);
            }}
            ref={fileInputRef}
            required
            type="file"
          />
          <Label
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left"
            htmlFor={inputId}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground">
              {selectedFileName ? (
                <FileTextIcon className="size-4" />
              ) : (
                <UploadIcon className="size-4" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {selectedFileName ?? "Choose a PDF file"}
              </span>
              <span className="block text-xs leading-5 text-muted-foreground">
                {helpText ?? "PDF only · Max 10 MB"}
              </span>
            </span>
          </Label>
          <p
            className="sr-only"
            id={helpId}
          >
            {helpText ?? "PDF only · Max 10 MB"}
          </p>
          {errorMessage ? (
            <Alert id={errorId} variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
        </div>
      </div>

      <div className="flex w-full flex-col-reverse gap-2 sm:mr-auto sm:w-auto sm:min-w-40 sm:flex-row sm:justify-start">
        {onCancel ? (
          <Button onClick={onCancel} type="button" variant="outline">
            Cancel
          </Button>
        ) : null}
        <SubmitButton
          disabled={isSubmitting}
          idleLabel={submitLabel}
          pendingLabel="Uploading…"
        />
      </div>
    </form>
  );
}
