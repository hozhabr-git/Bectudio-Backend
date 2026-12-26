"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteCampaignPilotAction } from "@/features/campaign-studio/actions";

export function DeleteCampaignButton({
  campaignId,
  campaignName,
}: {
  campaignId: string;
  campaignName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) setErrorMessage(null);
  }

  function handleConfirm() {
    setErrorMessage(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("campaign_id", campaignId);
      const result = await deleteCampaignPilotAction(formData);

      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }

      setOpen(false);
      router.refresh();
    });
  }

  return (
    <ConfirmDialog
      confirmLabel="Delete Campaign"
      description={`All work in "${campaignName}" will be permanently deleted, including its documents, Campaign Brain history, Creative Brief, Visual Development, and proposals. This cannot be undone.`}
      errorMessage={errorMessage}
      isPending={isPending}
      onConfirm={handleConfirm}
      onOpenChange={handleOpenChange}
      open={open}
      pendingLabel="Deleting..."
      title={`Delete "${campaignName}"?`}
      trigger={
        <Button
          className="gap-2"
          size="sm"
          type="button"
          variant="ghost"
        >
          <Trash2Icon className="size-4" />
          Delete Campaign
        </Button>
      }
    />
  );
}
