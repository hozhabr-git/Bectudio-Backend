"use client";

import {
  coreStudioAssignOptions,
  vipAgentTypeChoices,
} from "@/features/admin/skill-lines/types";

const fieldClassName =
  "h-8 w-full min-w-40 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground";

export function AgentTypeInput({
  id,
  defaultValue = "",
  required = false,
  onValueChange,
}: {
  id: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const listId = `${id}-choices`;
  return (
    <>
      <input
        aria-label="Choose agent type"
        className={fieldClassName}
        defaultValue={defaultValue}
        id={id}
        list={listId}
        name="runtime_agent_key"
        onChange={(event) => onValueChange?.(event.target.value)}
        placeholder="Choose agent type"
        required={required}
        type="text"
      />
      <datalist id={listId}>
        {vipAgentTypeChoices().map((type) => (
          <option key={type.key} value={type.name}>
            {type.key}
          </option>
        ))}
      </datalist>
    </>
  );
}

export function CoreAssignSelect({
  id,
  defaultValue = "",
}: {
  id: string;
  defaultValue?: string;
}) {
  return (
    <select
      aria-label="Choose skill"
      className={fieldClassName}
      defaultValue={defaultValue}
      id={id}
      name="runtime_agent_key"
      required
    >
      {defaultValue ? null : <option value="">Choose</option>}
      {coreStudioAssignOptions.map((option) => (
        <option key={option.key} value={option.name}>
          {option.name}
        </option>
      ))}
    </select>
  );
}
