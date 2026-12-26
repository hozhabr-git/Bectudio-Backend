import {
  BookOpenIcon,
  ImageIcon,
  MegaphoneIcon,
  SparklesIcon,
  VideoIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

import { DSCard, DSCardBody, DSCardHeader } from "@/components/ds/Card";
import { AgentActivationForm } from "@/features/agents/catalog/components/AgentActivationForm";
import {
  agentDisplayStateLabels,
  canActivateAgentRole,
} from "@/features/agents/catalog/schema";
import { AgentChatPanel } from "@/features/agents/runs/components/AgentRunPanel";
import { textModelChoices } from "@/features/agents/runs/model-choices";
import { listSkillProjectAssetsForBrand } from "@/features/agents/skills/project-assets";
import {
  listVipSkillMentionNames,
  skillReadingPreview,
} from "@/features/agents/skills/vip-files";
import type {
  AgentCatalogAccess,
  AgentCatalogItem,
  CatalogAgentDisplayState,
} from "@/features/agents/catalog/types";
import type { AgentGeneratedMediaPage } from "@/features/agents/runs/region-edit";
import type { SkillChatIndex } from "@/features/agents/runs/skill-chats";
import type { AgentRunHistoryItem } from "@/features/agents/runs/types";
import type {
  ImageModelId,
  TextModelId,
  VideoModelId,
  VideoQualityId,
} from "@/lib/openrouter/models";

const agentIcons: Record<string, LucideIcon> = {
  STORY_TELLER: BookOpenIcon,
  IMAGE_GENERATOR: ImageIcon,
  VIDEO_GENERATOR: VideoIcon,
  CAMPAIGN_MAKER: MegaphoneIcon,
  BRAND_DIGITAL_ACTIVATION: ZapIcon,
};

const stateTokenColors: Record<CatalogAgentDisplayState, string> = {
  ACTIVE: "var(--bv-brand-deep)",
  AVAILABLE: "var(--bv-c2-b)",
  LOCKED_BY_BRAIN: "var(--bv-c1-b)",
  LOCKED_BY_PLAN: "var(--bv-ink-3)",
  SUSPENDED: "#c02c2c",
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Not recorded";
}

export function AgentDetail({
  access,
  agent,
  runHistory = [],
  mediaHistory,
  generatedMediaPage,
  defaultTextModel,
  defaultImageModel,
  defaultImageAspectRatio,
  defaultVideoModel,
  defaultVideoQuality,
  skillLine = "general",
  textModelOptions,
  initialChatIndex = null,
  hideVideoDuration = false,
  userId,
}: {
  access: AgentCatalogAccess;
  agent: AgentCatalogItem;
  runHistory?: AgentRunHistoryItem[];
  mediaHistory?: AgentRunHistoryItem[];
  generatedMediaPage?: AgentGeneratedMediaPage;
  defaultTextModel?: TextModelId;
  defaultImageModel?: ImageModelId;
  defaultImageAspectRatio?: string;
  defaultVideoModel?: VideoModelId;
  defaultVideoQuality?: VideoQualityId;
  skillLine?: "general" | "vip";
  textModelOptions?: Array<{ id: string; label: string }>;
  initialChatIndex?: SkillChatIndex | null;
  hideVideoDuration?: boolean;
  userId?: string;
}) {
  const Icon = agentIcons[agent.key] ?? SparklesIcon;
  const stateColor = stateTokenColors[agent.displayState];
  const canActivate = canActivateAgentRole(access.membershipRole);
  const mentionTags = [
    ...new Set(
      skillLine === "vip"
        ? listVipSkillMentionNames(agent.key)
        : listSkillProjectAssetsForBrand(access.brandName).map(
            (asset) => asset.name,
          ),
    ),
  ];

  return (
    <div className={agent.displayState === "ACTIVE" ? undefined : "space-y-6"}>
      {agent.displayState === "ACTIVE" ? (
        <AgentChatPanel
          agent={agent}
          brandId={access.brandId}
          brandName={access.brandName}
          userId={userId}
          mentionTags={mentionTags}
          defaultImageModel={defaultImageModel}
          defaultImageAspectRatio={defaultImageAspectRatio}
          defaultTextModel={defaultTextModel}
          defaultVideoModel={defaultVideoModel}
          defaultVideoQuality={defaultVideoQuality}
          generatedMediaPage={generatedMediaPage}
          initialChatIndex={initialChatIndex}
          mediaHistory={mediaHistory}
          runHistory={runHistory}
          textModelOptions={textModelOptions ?? textModelChoices()}
          hideVideoDuration={hideVideoDuration}
          skillLines={skillLine === "vip" ? skillReadingPreview(agent.key) : []}
          vipSkillKey={skillLine === "vip" ? agent.key : undefined}
        />
      ) : (
        <>
          <DSCard tone="default" className="relative">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl"
              style={{ background: "var(--bv-brand-tint-16)" }}
            />
            <DSCardBody className="relative flex flex-col gap-6 px-6 py-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                <span
                  aria-hidden
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white"
                  style={{
                    background: "var(--bv-brand-mid)",
                    boxShadow: "0 10px 26px var(--bv-brand-tint-32)",
                  }}
                >
                  <Icon className="size-7" strokeWidth={1.8} />
                </span>
                <div className="space-y-1.5">
                  <h2
                    className="text-2xl font-semibold tracking-tight"
                    style={{ color: "var(--bv-ink)" }}
                  >
                    {agent.name}
                  </h2>
                  <p className="text-sm leading-6" style={{ color: "var(--bv-ink-3)" }}>
                    {agent.description}
                  </p>
                  {skillLine === "vip" ? (
                    <p className="text-xs uppercase tracking-[0.14em]" style={{ color: "var(--bv-ink-3)" }}>
                      VIP skill
                    </p>
                  ) : null}
                </div>
              </div>
              <span
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em]"
                style={{
                  color: stateColor,
                  background: `${stateColor}14`,
                  border: `1px solid ${stateColor}33`,
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: stateColor }}
                />
                {agentDisplayStateLabels[agent.displayState]}
              </span>
            </DSCardBody>
            <div
              className="grid grid-cols-1 gap-px border-t sm:grid-cols-3"
              style={{ background: "var(--bv-line)", borderColor: "var(--bv-line)" }}
            >
              <MetaCell label="Brand" value={access.brandName} />
              <MetaCell label="Role" value={access.membershipRole} />
              <MetaCell
                label="Activated"
                value={formatDate(agent.activatedAt)}
                mono
              />
            </div>
            {agent.stateMessage ? (
              <div
                className="border-t px-6 py-3 text-xs"
                style={{
                  borderColor: "var(--bv-line)",
                  color: "var(--bv-ink-3)",
                  background: "var(--bv-card-soft)",
                }}
              >
                {agent.stateMessage}
              </div>
            ) : null}
          </DSCard>

          <DSCard tone="default">
            <DSCardHeader>
              <span className="ds-eyebrow">Activation</span>
              <h3
                className="mt-2 text-lg font-semibold"
                style={{ color: "var(--bv-ink)" }}
              >
                Unlock this agent
              </h3>
              <p className="ds-body mt-1">
                Owners and Executive Managers can activate available agents once
                Brand Brain is ready.
              </p>
            </DSCardHeader>
            <DSCardBody>
              <AgentActivationForm agent={agent} canActivate={canActivate} />
            </DSCardBody>
          </DSCard>
        </>
      )}
    </div>
  );
}

function MetaCell({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div
      className="flex flex-col gap-1 px-6 py-4"
      style={{ background: "var(--bv-card)" }}
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: "var(--bv-ink-4)" }}>
        {label}
      </span>
      <span
        className={mono ? "font-mono text-xs" : "text-sm font-medium"}
        style={{ color: "var(--bv-ink)" }}
      >
        {value}
      </span>
    </div>
  );
}
