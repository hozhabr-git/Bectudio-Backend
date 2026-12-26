"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updatePluginAction } from "@/features/admin/skill-lines/actions";
import { initialSkillLineFormState } from "@/features/admin/skill-lines/types";

export function UpdatePluginForm({
  pluginKey,
  pluginName,
  brandId,
}: {
  pluginKey: string;
  pluginName: string;
  brandId?: string;
}) {
  const [state, action, pending] = useActionState(
    updatePluginAction,
    initialSkillLineFormState,
  );

  return (
    <form action={action} className="space-y-3">
      <input name="plugin_key" type="hidden" value={pluginKey} />
      {brandId ? <input name="brand_id" type="hidden" value={brandId} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`plugin-name-${pluginKey}`}>Plugin name</Label>
          <Input
            defaultValue={pluginName}
            id={`plugin-name-${pluginKey}`}
            name="name"
            placeholder="Brand plugin"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`plugin-file-${pluginKey}`}>Plugin zip files</Label>
          <Input
            accept=".zip,application/zip,application/x-zip-compressed"
            id={`plugin-file-${pluginKey}`}
            multiple
            name="skill_file"
            required
            type="file"
          />
        </div>
      </div>
      {state.message ? (
        <p className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {state.message}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Upload one or more zip files. They replace this whole plugin, the same way a plugin is added.
        </p>
      )}
      <Button disabled={pending} size="sm" type="submit" variant="outline">
        {pending ? "Updating…" : "Update plugin"}
      </Button>
    </form>
  );
}
