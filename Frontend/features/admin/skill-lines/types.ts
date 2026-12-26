import {
  assignableUserAgentDefinitions,
  catalogAgentDefinitions,
} from "@/features/agents/catalog/schema";

export const PLUGIN_AGENT_TYPE = "PLUGIN";
export const COPY_WRITER_AGENT_TYPE = "COPY_WRITER";

export const vipAgentTypeExtras = [
  { key: COPY_WRITER_AGENT_TYPE, name: "Copy Writer" },
] as const;

export const coreStudioAssignOptions = [
  { key: "BRAND_CREATIVE", name: "Brand Creative" },
  { key: "CAMPAIGN_MAKER", name: "Campaign" },
  { key: "COPY_WRITER", name: "Copywriter" },
  { key: "CREATIVE_PRODUCTION_ORCHESTRATOR", name: "Creative Production Orchestrator" },
  { key: "IDENTITY", name: "Identity" },
  { key: "IMAGE_GENERATOR", name: "Image Generator" },
  { key: "KNOWLEDGE", name: "Knowledge" },
  { key: "PUBLICATION", name: "Publication" },
  { key: "SCIENTIFIC_CLARITY_WRITER", name: "Scientific Clarity Writer" },
  { key: "SOCIAL", name: "Social" },
  { key: "VIDEO_DIRECTOR", name: "Video Director" },
  { key: "VIDEO_GENERATOR", name: "Video Generator" },
  { key: "VISUAL_BRIEF_DIRECTOR", name: "Visual Brief Director" },
] as const;

export function coreStudioAssignOption(value: string) {
  const raw = value.trim().toLowerCase();
  if (!raw) return null;
  return (
    coreStudioAssignOptions.find(
      (option) => option.name.toLowerCase() === raw || option.key.toLowerCase() === raw,
    ) ?? null
  );
}

export function coreStudioAssignDefault(name: string) {
  const hay = name.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const match = [...coreStudioAssignOptions]
    .sort((left, right) => right.name.length - left.name.length)
    .find((option) => hay.includes(option.name.toLowerCase()));
  return match?.name ?? "";
}

export function vipAgentTypeChoices() {
  const choices = [
    { key: PLUGIN_AGENT_TYPE, name: "Plugin" },
    ...vipAgentTypeExtras.map((type) => ({ key: type.key, name: type.name })),
    ...assignableUserAgentDefinitions(),
  ];
  const seen = new Set<string>();
  return choices.filter((choice) => {
    if (seen.has(choice.key)) return false;
    seen.add(choice.key);
    return true;
  });
}

export function vipAgentTypeLabel(key: string) {
  return vipAgentTypeChoices().find((type) => type.key === key)?.name ?? null;
}

export function assignedSidebarAgentName(runtimeAgentKey: string | undefined) {
  const key = runtimeAgentKey?.trim() ?? "";
  return (
    coreStudioAssignOption(key)?.name ??
    catalogAgentDefinitions.find((definition) => definition.key === key)?.name ??
    vipAgentTypeLabel(key) ??
    "Secure chat"
  );
}

export function frontendAgentSkills<
  T extends { runtimeAgentKey?: string | null; name: string },
>(skills: T[]) {
  return skills.flatMap((skill) => {
    const runtime = skill.runtimeAgentKey?.trim() ?? "";
    if (!runtime || runtime === PLUGIN_AGENT_TYPE) return [];
    return [{ ...skill, name: assignedSidebarAgentName(runtime) }];
  });
}

function compactAgentType(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function resolveTypedAgentType(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  const core = coreStudioAssignOption(raw);
  if (core) return core.key;
  const choices = vipAgentTypeChoices();
  const byKey = choices.find((type) => type.key.toLowerCase() === raw.toLowerCase());
  if (byKey) return byKey.key;
  const byName = choices.find((type) => type.name.toLowerCase() === raw.toLowerCase());
  if (byName) return byName.key;
  const wanted = compactAgentType(raw);
  if (!wanted) return null;
  const exact = choices.find(
    (type) => compactAgentType(type.key) === wanted || compactAgentType(type.name) === wanted,
  );
  if (exact) return exact.key;
  const partial = choices.filter((type) => {
    const name = compactAgentType(type.name);
    const key = compactAgentType(type.key);
    return (
      name.startsWith(wanted) ||
      key.startsWith(wanted) ||
      name.includes(wanted) ||
      key.includes(wanted)
    );
  });
  return partial.length === 1 ? partial[0]?.key ?? null : null;
}

export function isExtraVipAgentType(value: string) {
  return vipAgentTypeExtras.some((type) => type.key === value);
}

export type SkillLineFormState = {
  status: "idle" | "error" | "success";
  message: string;
};

export const initialSkillLineFormState: SkillLineFormState = {
  status: "idle",
  message: "",
};
