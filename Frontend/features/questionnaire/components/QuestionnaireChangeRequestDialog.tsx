"use client";

import { useActionState, useState } from "react";
import { BadgeCheckIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { VoiceTextarea } from "./VoiceTextarea";
import { SubmitButton } from "@/features/auth/components/SubmitButton";
import { createChangeRequestAction } from "@/features/change-requests/actions";
import { initialCreateChangeRequestFormState } from "@/features/change-requests/schema";
import { useI18n } from "@/lib/i18n/locale-provider";

export function QuestionnaireChangeRequestDialog({
  sectionKey,
  triggerClassName,
  triggerLabel,
}: {
  sectionKey: string;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const { t } = useI18n();
  const label = triggerLabel ?? t("questionnaire.requestChange");
  const [open, setOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [recording, setRecording] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    async (
      previousState: typeof initialCreateChangeRequestFormState,
      formData: FormData,
    ) => {
      const nextState = await createChangeRequestAction(previousState, formData);

      if (nextState.status === "success") {
        setOpen(false);
        setReason("");
        setSubmittedMessage(t("questionnaire.changeReview"));
        setSuccessOpen(true);
      }

      return nextState;
    },
    initialCreateChangeRequestFormState,
  );
  const reasonIsEmpty = reason.trim().length === 0;

  return (
    <>
      <Dialog onOpenChange={next => { setOpen(next); if (!next) setRecording(false); }} open={open}>
        <DialogTrigger asChild>
          {triggerClassName ? (
            <button className={triggerClassName} type="button">
              {label}
            </button>
          ) : (
            <Button type="button">{label}</Button>
          )}
        </DialogTrigger>
        <DialogContent
          className="max-w-xl"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{t("questionnaire.requestChange")}</DialogTitle>
            <DialogDescription>
              {t("questionnaire.changeBody")}
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} className="grid gap-4" onSubmit={event => { if (recording) event.preventDefault(); }}>
            <input name="target_type" type="hidden" value="INTAKE_SECTION" />
            <input name="section_key" type="hidden" value={sectionKey} />
            <input name="question_target" type="hidden" value="" />
            <input name="module_id" type="hidden" value="" />
            <input name="comment" type="hidden" value={reason} />

            {state.status === "error" ? (
              <Alert variant="destructive">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="change-request-reason">{t("questionnaire.changeReason")}</Label>
              <VoiceTextarea
                id="change-request-reason"
                name="reason"
                onValueChange={setReason}
                onRecordingChange={setRecording}
                disabled={pending}
                placeholder={t("questionnaire.changePlaceholder")}
                required
                value={reason}
              />
            </div>

            <div className="flex justify-end">
              <SubmitButton
                disabled={reasonIsEmpty || recording}
                idleLabel={t("questionnaire.requestChange")}
                pendingLabel={t("questionnaire.changeSubmitting")}
              />
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setSuccessOpen} open={successOpen}>
        <DialogContent
          className="max-w-md"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BadgeCheckIcon className="size-5 text-emerald-600" />
              Request submitted
            </DialogTitle>
            <DialogDescription>
              {submittedMessage ??
                "Your request is now under review. We'll notify you by email once a decision is made."}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
