import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { DevelopmentTryStudio } from "@/features/development/components/DevelopmentTryStudio";
import { configuredImageAspectRatio } from "@/features/agents/runs/image-format";
import {
  imageModelChoices,
  videoModelChoices,
} from "@/features/agents/runs/model-choices";
import { getBrandModelDefaults } from "@/features/agents/runs/services";
import { listPluginMakerProjects } from "@/features/plugin-maker/repository";
import { configuredImageModel } from "@/lib/image/config";
import { listOpenRouterTextModels } from "@/lib/openrouter/text-models";
import { ROUTES } from "@/lib/routes";
import {
  configuredVideoModel,
  readDefaultVideoQuality,
} from "@/lib/video/config";

export const metadata: Metadata = {
  title: "Try skills",
};

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function DevelopmentTryPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; skill?: string }>;
}) {
  const params = await searchParams;
  const { profile } = await requireUserProfile(ROUTES.developmentTry);
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!isDevelopmentUserBrand(access.brandName) || !access.brandId) redirect(ROUTES.home);
  const [projects, defaults, textModelOptions] = await Promise.all([
    listPluginMakerProjects(access.brandId, profile.id).catch(() => []),
    getBrandModelDefaults(access.brandId).catch(() => null),
    listOpenRouterTextModels().catch(() => []),
  ]);
  const imageModelOptions = imageModelChoices();
  const videoModelOptions = videoModelChoices();
  const defaultImageModel = imageModelOptions.find(
    (choice) => choice.id === configuredImageModel(),
  )?.id;
  const defaultVideoModel = videoModelOptions.find(
    (choice) => choice.id === configuredVideoModel(),
  )?.id;

  return (
    <DevelopmentTryStudio
      accountId={profile.id}
      defaultImageAspectRatio={configuredImageAspectRatio()}
      defaultImageModel={defaultImageModel}
      defaultTextModel={defaults?.text}
      defaultVideoModel={defaultVideoModel}
      defaultVideoQuality={readDefaultVideoQuality()}
      imageModelOptions={imageModelOptions}
      initialProjectId={params.project?.trim() ?? ""}
      initialSkillName={params.skill?.trim() ?? ""}
      projects={projects}
      textModelOptions={textModelOptions}
      videoModelOptions={videoModelOptions}
    />
  );
}
