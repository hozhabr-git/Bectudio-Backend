"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { importVipSkillAction } from "@/features/admin/skill-lines/actions";
import { initialSkillLineFormState } from "@/features/admin/skill-lines/types";

export function ImportVipSkillForm() {
  const [state, action, pending] = useActionState(
    importVipSkillAction,
    initialSkillLineFormState,
  );
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="skill-line">Skill line</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            defaultValue="general"
            id="skill-line"
            name="skill_line"
          >
            <option value="general">General</option>
            <option value="vip">VIP</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="vip-skill-name">Skill name</Label>
          <Input
            id="vip-skill-name"
            name="name"
            placeholder="Skill name"
            required
          />
        </div>
      </div>
        <div className="space-y-2">
          <Label htmlFor="vip-skill-file">Skill files</Label>
          <Input
            accept=".md,.txt,.zip,text/markdown,text/plain,application/zip"
            id="vip-skill-file"
            multiple
            name="skill_file"
            type="file"
          />
        </div>
      <div className="space-y-2">
        <Label htmlFor="vip-skill-body">Or paste the skill file</Label>
        <Textarea
          id="vip-skill-body"
          name="body"
          placeholder="System design for this skill"
          rows={8}
        />
      </div>
      {state.message ? (
        <p className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {state.message}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          General needs one or more zip files. VIP needs the skill text pasted above, then an assignment on the brand.
        </p>
      )}
      <Button disabled={pending} type="submit">
        {pending ? "Adding…" : "Add skill"}
      </Button>
    </form>
  );
}
