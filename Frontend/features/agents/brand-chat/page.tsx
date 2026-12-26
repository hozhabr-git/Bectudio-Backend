import { redirect } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { AgentChatPanel } from "@/features/agents/runs/components/AgentRunPanel";
import { getAgentCatalogDetail } from "@/features/agents/catalog/queries";
import type { AgentCatalogItem } from "@/features/agents/catalog/types";
import { getBrandChatHistory } from "@/features/agents/runs/queries";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import {
  loadOrCreateSkillChatIndex,
  skillChatMemoryKey,
} from "@/features/agents/runs/skill-chat-store";
import {
  imageModelChoices,
  videoModelChoices,
} from "@/features/agents/runs/model-choices";
import { listOpenRouterTextModels } from "@/lib/openrouter/text-models";
import { configuredImageAspectRatio } from "@/features/agents/runs/image-format";
import { listVipSkillMentionNames } from "@/features/agents/skills/vip-files";
import { listBrandChatSkills } from "@/features/agents/skills/resolve";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { configuredImageModel } from "@/lib/image/config";
import { ROUTES } from "@/lib/routes";
import {
  configuredVideoModel,
  readDefaultVideoQuality,
} from "@/lib/video/config";

export async function BrandPluginChat({ profileId }: { profileId: string }) {
  const access = await getBrandAccessSummaryForProfile(profileId);
  if (!access.brandId || !access.brandName) {
    redirect(ROUTES.home);
  }

  const [skills, secureChat, runHistory, defaults] = await Promise.all([
    listBrandChatSkills(access.brandId).catch(() => []),
    getAgentCatalogDetail({
      profileId,
      agentKey: "secure-chat",
    }).catch(() => null),
    getBrandChatHistory({
      brandId: access.brandId,
      userId: profileId,
    }).catch(() => []),
    getBrandModelDefaults(access.brandId).catch(() => null),
  ]);
  const agent: AgentCatalogItem = {
    key: "SECURE_CHAT",
    slug: "brand",
    name: access.brandName,
    description:
      "One chat for this brand. Each request goes to the plugin skill that should answer it.",
    agentId: secureChat?.agent.agentId ?? null,
    entitlementId: secureChat?.agent.entitlementId ?? null,
    entitlementStatus: secureChat?.agent.entitlementStatus ?? null,
    displayState: "ACTIVE",
    isActivatable: false,
    stateMessage: "This brand chat can call every installed plugin skill.",
    activatedAt: secureChat?.agent.activatedAt ?? null,
  };
  const imageChoices = imageModelChoices();
  const videoChoices = videoModelChoices();
  const textChoices = await listOpenRouterTextModels();
  const preferredImageId = configuredImageModel();
  const defaultImage = imageChoices.find((choice) => choice.id === preferredImageId)?.id;
  const defaultVideo = videoChoices.find(
    (choice) => choice.id === configuredVideoModel(),
  )?.id;
  const mentionTags = [
    ...new Set(skills.flatMap((skill) => listVipSkillMentionNames(skill.key))),
  ];
  const memoryKey = skillChatMemoryKey({
    brandChat: true,
    agentKey: agent.key,
  });
  const initialChatIndex = await loadOrCreateSkillChatIndex({
    brandId: access.brandId,
    userId: profileId,
    memoryKey,
    runs: runHistory,
  }).catch(() => null);

  return (
    <>
      <SetBreadcrumbLabels labels={{ [ROUTES.brandChat]: access.brandName }} />
      <AgentChatPanel
        agent={agent}
        brandChat
        brandId={access.brandId}
        brandName={access.brandName}
        defaultImageAspectRatio={configuredImageAspectRatio()}
        defaultImageModel={defaultImage}
        defaultTextModel={defaults?.text}
        defaultVideoModel={defaultVideo}
        defaultVideoQuality={readDefaultVideoQuality()}
        imageModelOptions={imageChoices}
        imageModelsVisible
        initialChatIndex={initialChatIndex}
        mentionTags={mentionTags}
        runHistory={runHistory}
        textModelOptions={textChoices}
        videoModelOptions={videoChoices}
      />
    </>
  );
}
