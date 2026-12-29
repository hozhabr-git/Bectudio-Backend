import { getStudioVisibility } from "@/features/agents/studio-queries";
import { studioVisible } from "@/features/agents/studio-visibility";
import { redirect } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { AgentChatPanel } from "@/features/agents/runs/components/AgentRunPanel";
import {
  catalogAgentDefinitionForKey,
  catalogAgentSlugForKey,
  isCatalogAgentKey,
} from "@/features/agents/catalog/schema";
import { getAgentCatalogDetail } from "@/features/agents/catalog/queries";
import type { AgentCatalogItem } from "@/features/agents/catalog/types";
import {
  listVipSkillMentionNames,
  skillReadingPreview,
} from "@/features/agents/skills/vip-files";
import {
  imageModelChoices,
  videoModelChoices,
} from "@/features/agents/runs/model-choices";
import { listOpenRouterTextModels } from "@/lib/openrouter/text-models";
import { configuredImageModel } from "@/lib/image/config";
import {
  configuredVideoModel,
  readDefaultVideoQuality,
} from "@/lib/video/config";
import {
  getAgentRunHistory,
  listAgentGeneratedMedia,
} from "@/features/agents/runs/queries";
import { configuredImageAspectRatio } from "@/features/agents/runs/image-format";
import { emptyGeneratedMediaPage } from "@/features/agents/runs/region-edit";
import { skillVideoExceptionFor } from "@/features/agents/runs/skill-exception-handler";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import {
  loadOrCreateSkillChatIndex,
  skillChatMemoryKey,
} from "@/features/agents/runs/skill-chat-store";
import { listAssignedVipSkills } from "@/features/agents/skills/resolve";
import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { agentPath, ROUTES, studioPath } from "@/lib/routes";

export async function AssignedVipSkillChat({
  profileId,
  routeKey,
  surface,
}: {
  profileId: string;
  routeKey: string;
  surface: "agent" | "studio";
}) {
  const access = await getBrandAccessSummaryForProfile(profileId);
  const assigned = access.brandId
    ? await listAssignedVipSkills(access.brandId).catch(() => [])
    : [];
  const route = routeKey.trim().toLowerCase();
  const skill = assigned.find(
    (item) =>
      item.slug === route ||
      item.key.toLowerCase() === route ||
      item.key.toLowerCase().replaceAll("_", "-") === route,
  );
  if (!skill || !access.brandName || !access.brandId) {
    redirect(ROUTES.home);
  }
  if (!studioVisible(await getStudioVisibility(access.brandId), skill.key)) redirect(ROUTES.home);
  if (surface === "agent" && skill.studio) {
    redirect(studioPath(skill.slug));
  }
  if (surface === "studio" && !skill.studio) {
    redirect(agentPath(skill.slug));
  }

  const runtimeKey = isCatalogAgentKey(skill.runtimeAgentKey)
    ? skill.runtimeAgentKey
    : skill.runtimeAgentKey === "VIDEO_DIRECTOR" ||
        /video[\s_-]*director/i.test(skill.runtimeAgentKey)
      ? "VIDEO_GENERATOR"
      : "SECURE_CHAT";
  const runtimeDetail = await getAgentCatalogDetail({
    profileId,
    agentKey: catalogAgentSlugForKey(runtimeKey),
    includeHiddenRuntime: true,
  });
  const definition = catalogAgentDefinitionForKey(runtimeKey);
  const agent: AgentCatalogItem = {
    key: runtimeKey,
    slug: skill.slug,
    name: skill.name,
    description:
      skill.runtimeAgentKey === "PLUGIN"
        ? "Plugin skill. It can call this brand's skills by name."
        : (definition?.description ?? "VIP skill"),
    agentId: runtimeDetail?.agent.agentId ?? null,
    entitlementId: runtimeDetail?.agent.entitlementId ?? null,
    entitlementStatus: runtimeDetail?.agent.entitlementStatus ?? null,
    displayState: "ACTIVE",
    isActivatable: false,
    stateMessage: "This VIP skill is active for the brand.",
    activatedAt: runtimeDetail?.agent.activatedAt ?? null,
  };
  const canRun = Boolean(agent.agentId) && runtimeDetail?.agent.displayState !== "SUSPENDED";
  const [runHistory, generatedMediaPage, defaults] =
    canRun && agent.agentId
      ? await Promise.all([
          getAgentRunHistory({
            brandId: access.brandId,
            agentId: agent.agentId,
            userId: profileId,
            vipSkillKey: skill.key,
            limit: 200,
          }).catch(() => []),
          listAgentGeneratedMedia({
            brandId: access.brandId,
            agentId: agent.agentId,
            userId: profileId,
          }).catch(() => emptyGeneratedMediaPage()),
          getBrandModelDefaults(access.brandId).catch(() => null),
        ])
      : [[], emptyGeneratedMediaPage(), null];
  const memoryKey = skillChatMemoryKey({
    vipSkillKey: skill.key,
    agentKey: agent.key,
  });
  const initialChatIndex = await loadOrCreateSkillChatIndex({
    brandId: access.brandId,
    userId: profileId,
    memoryKey,
    runs: runHistory,
  }).catch(() => null);
  const imageChoices = imageModelChoices();
  const videoChoices = videoModelChoices();
  const textChoices = await listOpenRouterTextModels();
  const preferredImageId = configuredImageModel();
  const defaultImage = imageChoices.find((choice) => choice.id === preferredImageId)?.id;
  const defaultVideo = videoChoices.find(
    (choice) => choice.id === configuredVideoModel(),
  )?.id;
  const pathname = surface === "studio" ? studioPath(routeKey) : agentPath(routeKey);

  return (
    <>
      <SetBreadcrumbLabels labels={{ [pathname]: skill.name }} />
      <AgentChatPanel
        agent={agent}
        brandId={access.brandId}
        brandName={access.brandName}
        userId={profileId}
        defaultImageAspectRatio={configuredImageAspectRatio()}
        defaultImageModel={defaultImage}
        defaultTextModel={defaults?.text}
        defaultVideoModel={defaultVideo}
        defaultVideoQuality={readDefaultVideoQuality()}
        imageModelOptions={imageChoices}
        imageModelsVisible={surface === "studio"}
        generatedMediaPage={generatedMediaPage}
        initialChatIndex={initialChatIndex}
        mentionTags={listVipSkillMentionNames(skill.key)}
        runHistory={runHistory}
        textModelOptions={textChoices}
        hideVideoDuration={Boolean(
          skillVideoExceptionFor({
            brandName: access.brandName,
            vipSkillKey: skill.key,
          })?.hidesDurationChoice,
        )}
        skillRuntime={skill.runtimeAgentKey}
        videoModelOptions={videoChoices}
        skillLines={skillReadingPreview(skill.key)}
        vipSkillKey={skill.key}
      />
    </>
  );
}
