"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { assignMemberBrainAction } from "@/features/admin/brands/actions";
import { initialBrandAdminActionState } from "@/features/admin/brands/types";

const selectTriggerClassName =
  "h-8 bg-background text-foreground dark:bg-background";
const selectMenuClassName =
  "dark border-border bg-popover text-popover-foreground";

export function BrandMemberBrainSelect({
  brains,
  brandId,
  membershipId,
}: {
  brains: Array<{ id: string; name: string }>;
  brandId: string;
  membershipId: string;
}) {
  const router = useRouter();
  const [brainId, setBrainId] = useState(brandId);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function assignBrain(nextBrandId: string) {
    if (nextBrandId === brandId) return;
    setBrainId(nextBrandId);
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("membership_id", membershipId);
      formData.set("brand_id", brandId);
      formData.set("next_brand_id", nextBrandId);
      const result = await assignMemberBrainAction(
        initialBrandAdminActionState,
        formData,
      );
      if (result.status === "error") {
        setBrainId(brandId);
        setError(result.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-1">
      <Select
        disabled={isPending || brains.length === 0}
        onValueChange={assignBrain}
        value={brainId}
      >
        <SelectTrigger
          aria-label="Assigned brain"
          className={selectTriggerClassName}
        >
          <SelectValue placeholder="Assigned brain" />
        </SelectTrigger>
        <SelectContent className={selectMenuClassName}>
          {brains.map((brain) => (
            <SelectItem key={brain.id} value={brain.id}>
              {brain.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
