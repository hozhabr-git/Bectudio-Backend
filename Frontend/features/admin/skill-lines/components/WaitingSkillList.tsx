"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  assignBrandVipSkillAction,
  omitBrandVipSkillAction,
  setVipSkillRuntimeAction,
} from "@/features/admin/skill-lines/actions";
import { CoreAssignSelect } from "@/features/admin/skill-lines/components/AgentTypeInput";
import {
  coreStudioAssignDefault,
  coreStudioAssignOptions,
} from "@/features/admin/skill-lines/types";
import { shownSkillName } from "@/features/admin/skill-lines/zip-skills";
import { cn } from "@/lib/utils";

export type AssignableSkill = {
  key: string;
  name: string;
  runtimeAgentKey: string;
  studio: boolean;
  assigned: boolean;
};

function stripeClass(index: number) {
  return index % 2 === 1 ? "bg-muted" : "bg-background";
}

function savedCoreRole(runtimeKey: string) {
  return coreStudioAssignOptions.find((option) => option.key === runtimeKey)?.name ?? "";
}

export function assignableSkillLabel(skill: Pick<AssignableSkill, "name" | "runtimeAgentKey">) {
  const name = shownSkillName(skill.name);
  return savedCoreRole(skill.runtimeAgentKey) || coreStudioAssignDefault(name) || name;
}

export function assignableSkillMatches(skill: AssignableSkill, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const name = shownSkillName(skill.name).toLowerCase();
  const label = assignableSkillLabel(skill).toLowerCase();
  return name.includes(needle) || label.includes(needle) || skill.name.toLowerCase().includes(needle);
}

export function CoreStudioSkillRow({
  agent,
  brandId,
  index,
}: {
  agent: AssignableSkill;
  brandId: string;
  index: number;
}) {
  const role = savedCoreRole(agent.runtimeAgentKey) || coreStudioAssignDefault(agent.name);
  return (
    <div className={cn("space-y-3 px-4 py-3", stripeClass(index))}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium">{role || shownSkillName(agent.name)}</p>
        <Badge variant={agent.assigned ? "secondary" : "outline"}>
          {agent.assigned ? "VIP" : "Waiting"}
        </Badge>
      </div>
      <form
        action={agent.assigned ? setVipSkillRuntimeAction : assignBrandVipSkillAction}
        className="flex flex-wrap items-center gap-2"
      >
        <input name="brand_id" type="hidden" value={brandId} />
        <input name="agent_key" type="hidden" value={agent.key} />
        <CoreAssignSelect defaultValue={role} id={`skill-role-${agent.key}`} />
        <label className="flex items-center gap-2 text-sm">
          <input
            defaultChecked={agent.studio}
            name="studio"
            type="checkbox"
            value="true"
          />
          <input name="studio" type="hidden" value="false" />
          Studio
        </label>
        <Button size="sm" type="submit" variant={agent.assigned ? "outline" : "default"}>
          {agent.assigned ? "Save type" : "Assign VIP"}
        </Button>
      </form>
      {agent.assigned ? (
        <form action={omitBrandVipSkillAction}>
          <input name="brand_id" type="hidden" value={brandId} />
          <input name="agent_key" type="hidden" value={agent.key} />
          <Button size="sm" type="submit" variant="outline">
            Remove from brand
          </Button>
        </form>
      ) : null}
    </div>
  );
}

export function WaitingSkillList({
  brandId,
  skills,
}: {
  brandId: string;
  skills: AssignableSkill[];
}) {
  const [query, setQuery] = useState("");
  const visible = skills.filter((skill) => assignableSkillMatches(skill, query));

  return (
    <div>
      <div className="border-b border-border bg-background px-4 py-3">
        <label className="sr-only" htmlFor="waiting-skill-search">
          Search waiting skills
        </label>
        <Input
          id="waiting-skill-search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search waiting skills"
          type="search"
          value={query}
        />
      </div>
      {visible.length === 0 ? (
        <p className="bg-background px-4 py-4 text-sm text-muted-foreground">
          No waiting skill matches that search.
        </p>
      ) : (
        <div className="divide-y divide-border">
          {visible.map((agent, index) => (
            <CoreStudioSkillRow
              agent={agent}
              brandId={brandId}
              index={index}
              key={agent.key}
            />
          ))}
        </div>
      )}
    </div>
  );
}
