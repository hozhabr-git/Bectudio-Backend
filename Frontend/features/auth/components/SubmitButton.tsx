"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

export function SubmitButton({
  disabled = false,
  idleLabel,
  pending = false,
  pendingLabel,
}: {
  disabled?: boolean;
  idleLabel: string;
  pending?: boolean;
  pendingLabel: string;
}) {
  const { pending: formPending } = useFormStatus();
  const isPending = pending || formPending;
  const isDisabled = disabled || isPending;

  return (
    <Button className="w-full" disabled={isDisabled} size="lg" type="submit">
      {isPending ? pendingLabel : idleLabel}
    </Button>
  );
}
