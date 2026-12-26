"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateVipSkillAction } from "@/features/admin/skill-lines/actions";
import { AgentTypeInput } from "@/features/admin/skill-lines/components/AgentTypeInput";
import {
  PLUGIN_AGENT_TYPE,
  initialSkillLineFormState,
  vipAgentTypeLabel,
} from "@/features/admin/skill-lines/types";

export function UpdateVipSkillForm({
  agentKey,
  agentName,
  body,
  runtimeAgentKey,
  studio = false,
  brandId,
}: {
  agentKey: string;
  agentName: string;
  body: string;
  runtimeAgentKey: string;
  studio?: boolean;
  brandId?: string;
}) {
  const [state, action, pending] = useActionState(
    updateVipSkillAction,
    initialSkillLineFormState,
  );

  return (
    <form action={action} className="space-y-3">
      <input name="agent_key" type="hidden" value={agentKey} />
      {brandId ? <input name="brand_id" type="hidden" value={brandId} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`vip-name-${agentKey}`}>Skill name</Label>
          <Input
            defaultValue={agentName}
            id={`vip-name-${agentKey}`}
            name="name"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`vip-type-${agentKey}`}>Agent type</Label>
          <AgentTypeInput
            defaultValue={vipAgentTypeLabel(runtimeAgentKey) ?? runtimeAgentKey}
            id={`vip-type-${agentKey}`}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`vip-file-${agentKey}`}>Replace with skill files</Label>
          <Input
            accept=".md,.txt,.zip,text/markdown,text/plain,application/zip"
            id={`vip-file-${agentKey}`}
            multiple
            name="skill_file"
            type="file"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm" htmlFor={`vip-studio-${agentKey}`}>
        <input
          defaultChecked={studio}
          id={`vip-studio-${agentKey}`}
          name="studio"
          type="checkbox"
          value="true"
        />
        Studio
      </label>
      <div className="space-y-2">
        <Label htmlFor={`vip-body-${agentKey}`}>Skill text</Label>
        <Textarea
          defaultValue={body}
          id={`vip-body-${agentKey}`}
          name="body"
          rows={12}
        />
      </div>
      {state.message ? (
        <p className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {state.message}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {runtimeAgentKey === PLUGIN_AGENT_TYPE
            ? "Update keeps the skills prefix on this name. You can edit the text or replace the package."
            : "Update the name, edit the text, or replace the package. Several zip files are saved as this one skill."}
        </p>
      )}
      <Button disabled={pending} size="sm" type="submit" variant="outline">
        {pending ? "Saving…" : "Update VIP skill"}
      </Button>
    </form>
  );
}
