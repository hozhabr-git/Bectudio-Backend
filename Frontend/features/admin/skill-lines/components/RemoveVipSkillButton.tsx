"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { removeVipSkillAction } from "@/features/admin/skill-lines/actions";
import { initialSkillLineFormState } from "@/features/admin/skill-lines/types";

export function RemoveVipSkillButton({
  agentKey,
  agentName,
  brandId,
}: {
  agentKey: string;
  agentName: string;
  brandId?: string;
}) {
  const [state, action, pending] = useActionState(
    removeVipSkillAction,
    initialSkillLineFormState,
  );

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(`Remove ${agentName} from the VIP list?`)) {
          event.preventDefault();
        }
      }}
    >
      <input name="agent_key" type="hidden" value={agentKey} />
      {brandId ? <input name="brand_id" type="hidden" value={brandId} /> : null}
      <Button disabled={pending} size="sm" type="submit" variant="destructive">
        {pending ? "Removing…" : "Remove"}
      </Button>
      {state.message ? (
        <p className={state.status === "error" ? "mt-2 text-sm text-destructive" : "mt-2 text-sm text-muted-foreground"}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
