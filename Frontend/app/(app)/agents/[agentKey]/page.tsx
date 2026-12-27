import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SetBreadcrumbLabels } from "@/components/app/breadcrumb-labels";
import { PageShell } from "@/components/ds/PageShell";
import { AgentDetail } from "@/features/agents/catalog/components/AgentDetail";
import { getAgentCatalogDetail } from "@/features/agents/catalog/queries";
import {
  getAgentRunHistory,
  listAgentGeneratedMedia,
} from "@/features/agents/runs/queries";
import { emptyGeneratedMediaPage } from "@/features/agents/runs/region-edit";
import { configuredImageAspectRatio } from "@/features/agents/runs/image-format";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import {
  loadOrCreateSkillChatIndex,
  skillChatMemoryKey,
} from "@/features/agents/runs/skill-chat-store";
import { skillVideoExceptionFor } from "@/features/agents/runs/skill-exception-handler";
import { AssignedVipSkillChat } from "@/features/agents/skills/assigned-skill-page";
import { listOpenRouterTextModels } from "@/lib/openrouter/text-models";
import { requireUserProfile } from "@/features/auth/queries";
import { configuredImageModel } from "@/lib/image/config";
import {
  localizeAgentDescription,
  localizeAgentName,
} from "@/features/agents/catalog/agent-copy";
import { getI18n } from "@/lib/i18n/get-locale";
import { ROUTES } from "@/lib/routes";
import {
  configuredVideoModel,
  readDefaultVideoQuality,
} from "@/lib/video/config";

export const metadata: Metadata = {
  title: "Agent Detail",
};

export const dynamic = "force-dynamic";
export const maxDuration = 800;

export default async function AgentCatalogDetailPage({
  params,
}: {
  params: Promise<{ agentKey: string }>;
}) {
  const { agentKey } = await params;
  const { profile } = await requireUserProfile(`/agents/${agentKey}`);
  const detail = await getAgentCatalogDetail({
    profileId: profile.id,
    agentKey,
  });

  if (!detail) {
    return (
      <AssignedVipSkillChat
        profileId={profile.id}
        routeKey={agentKey}
        surface="agent"
      />
    );
  }

  const vipSkillKeys = (detail.workspace.vipSkills ?? []).map(
    (skill) => skill.key,
  );
  const skillLine = vipSkillKeys.includes(detail.agent.key) ? "vip" : "general";
  if (vipSkillKeys.length > 0 && skillLine !== "vip") {
    redirect(ROUTES.home);
  }

  const canRunAgent =
    detail.agent.displayState === "ACTIVE" && Boolean(detail.agent.agentId);
  const textModelOptions = await listOpenRouterTextModels();
  const [runHistory, generatedMediaPage, defaults] =
    canRunAgent && detail.agent.agentId
      ? await Promise.all([
          getAgentRunHistory({
            brandId: detail.workspace.access.brandId,
            agentId: detail.agent.agentId,
            userId: profile.id,
          }).catch(() => []),
          listAgentGeneratedMedia({
            brandId: detail.workspace.access.brandId,
            agentId: detail.agent.agentId,
            userId: profile.id,
          }).catch(() => emptyGeneratedMediaPage()),
          getBrandModelDefaults(detail.workspace.access.brandId).catch(
            () => null,
          ),
        ])
      : [[], emptyGeneratedMediaPage(), null];

  const memoryKey = skillChatMemoryKey({
    vipSkillKey: skillLine === "vip" ? detail.agent.key : undefined,
    agentKey: detail.agent.key,
  });
  const initialChatIndex = await loadOrCreateSkillChatIndex({
    brandId: detail.workspace.access.brandId,
    userId: profile.id,
    memoryKey,
    runs: runHistory,
  }).catch(() => null);
  const { locale, t } = await getI18n();
  const localizedAgent = {
    ...detail.agent,
    name: localizeAgentName(detail.agent.key, detail.agent.name, locale),
    description: localizeAgentDescription(
      detail.agent.key,
      detail.agent.description,
      locale,
    ),
  };
  const hideVideoDuration = Boolean(
    skillVideoExceptionFor({
      brandName: detail.workspace.access.brandName,
      vipSkillKey: skillLine === "vip" ? detail.agent.key : undefined,
    })?.hidesDurationChoice,
  );

  return (
    <>
      <SetBreadcrumbLabels
        labels={{ [`/agents/${agentKey}`]: localizedAgent.name }}
      />
      {canRunAgent ? (
        <AgentDetail
          access={detail.workspace.access}
          agent={localizedAgent}
          defaultImageAspectRatio={configuredImageAspectRatio()}
          defaultImageModel={configuredImageModel()}
          defaultTextModel={defaults?.text}
          defaultVideoModel={configuredVideoModel()}
          defaultVideoQuality={readDefaultVideoQuality()}
          generatedMediaPage={generatedMediaPage}
          initialChatIndex={initialChatIndex}
          runHistory={runHistory}
          hideVideoDuration={hideVideoDuration}
          skillLine={skillLine}
          textModelOptions={textModelOptions}
          userId={profile.id}
        />
      ) : (
        <PageShell
          eyebrow={t("home.agent")}
          subtitle={localizedAgent.description}
          title={localizedAgent.name}
        >
          <AgentDetail
            access={detail.workspace.access}
            agent={localizedAgent}
            defaultImageAspectRatio={configuredImageAspectRatio()}
            defaultImageModel={configuredImageModel()}
            defaultTextModel={defaults?.text}
            defaultVideoModel={configuredVideoModel()}
            defaultVideoQuality={readDefaultVideoQuality()}
            generatedMediaPage={generatedMediaPage}
            initialChatIndex={initialChatIndex}
            runHistory={runHistory}
            hideVideoDuration={hideVideoDuration}
            skillLine={skillLine}
            textModelOptions={textModelOptions}
            userId={profile.id}
          />
        </PageShell>
      )}
    </>
  );
}
