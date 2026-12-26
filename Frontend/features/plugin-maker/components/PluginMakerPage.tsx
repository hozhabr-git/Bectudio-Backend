import "server-only";

import { notFound, redirect } from "next/navigation";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { brandIconPublicUrl } from "@/features/admin/brand-icons/storage";
import { isDevelopmentUserBrand } from "@/features/development/access";
import { requireUserProfile } from "@/features/auth/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { PluginMakerStudio } from "@/features/plugin-maker/components/PluginMakerStudio";
import {
  getPluginMakerProject,
  listPluginMakerChats,
  listPluginMakerProjects,
} from "@/features/plugin-maker/repository";
import {
  type AccountMakerChat,
  type PluginMakerProject,
  type PluginMakerProjectSummary,
} from "@/features/plugin-maker/schema";
import { hasOpenRouterEnv } from "@/lib/openrouter/client";
import { TEXT_MODELS } from "@/lib/openrouter/models";
import { listOpenRouterTextModels } from "@/lib/openrouter/text-models";
import { ROUTES } from "@/lib/routes";

function missingTable(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return message.includes("[42P01]") || message.includes("42P01");
}

async function brandLogoDataUrl(brandId: string | null) {
  if (!brandId) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("brands")
      .select("icon_path")
      .eq("id", brandId)
      .maybeSingle<{ icon_path: string | null }>();
    const url = brandIconPublicUrl(data?.icon_path ?? null);
    if (!url) return null;
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "image/png";
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 1_500_000) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

function defaultModelId(models: Array<{ id: string }>) {
  return (
    models.find((model) => /sonnet/i.test(model.id))?.id ??
    models[0]?.id ??
    "anthropic/claude-sonnet-5.5"
  );
}

export async function PluginMakerPage({
  projectId,
  maker = "plugin",
}: {
  projectId?: string;
  maker?: "plugin" | "presentation";
}) {
  const { profile } = await requireUserProfile(
    maker === "presentation" ? ROUTES.presentationMaker : ROUTES.pluginMaker,
  );
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!isDevelopmentUserBrand(access.brandName)) redirect(ROUTES.home);
  const textModels = hasOpenRouterEnv()
    ? await listOpenRouterTextModels()
    : TEXT_MODELS.map((model) => ({ id: model.id, label: model.name }));
  const brandId = access.brandId;
  const brandLogo = await brandLogoDataUrl(brandId);

  let projects: PluginMakerProjectSummary[] = [];
  let accountChats: AccountMakerChat[] = [];
  let project: PluginMakerProject | null = null;
  let storageMessage: string | null = brandId
    ? null
    : "Saving needs an active brand. You can still download a package from the chat.";

  if (brandId) {
    try {
      projects = await listPluginMakerProjects(brandId, profile.id);
      try {
        accountChats = await listPluginMakerChats(profile.id, maker);
      } catch (chatError) {
        if (!missingTable(chatError)) throw chatError;
      }
      if (projectId) {
        project = await getPluginMakerProject(brandId, projectId, profile.id);
      }
    } catch (error) {
      if (!missingTable(error)) throw error;
      storageMessage =
        "Saving is unavailable until the plugin maker database migration is applied. Download still works.";
    }
  }

  if (projectId && !storageMessage && !project) notFound();

  return (
    <PluginMakerStudio
      accountChats={accountChats}
      accountId={profile.id}
      brandLogo={brandLogo}
      defaultModelId={defaultModelId(textModels)}
      initial={project}
      maker={maker}
      openRouterReady={hasOpenRouterEnv()}
      projects={maker === "presentation" ? projects.filter((item) => item.kind === "presentation") : projects}
      storageMessage={storageMessage}
      textModels={textModels}
    />
  );
}
