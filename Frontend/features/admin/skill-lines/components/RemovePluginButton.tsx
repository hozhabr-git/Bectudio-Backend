"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { removePluginAction } from "@/features/admin/skill-lines/actions";
import { initialSkillLineFormState } from "@/features/admin/skill-lines/types";

export function RemovePluginButton({
  pluginKey,
  pluginName,
  brandId,
}: {
  pluginKey: string;
  pluginName: string;
  brandId?: string;
}) {
  const [state, action, pending] = useActionState(
    removePluginAction,
    initialSkillLineFormState,
  );

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(`Remove ${pluginName} and its skills from the VIP list?`)) {
          event.preventDefault();
        }
      }}
    >
      <input name="plugin_key" type="hidden" value={pluginKey} />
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
