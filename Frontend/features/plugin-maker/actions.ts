"use server";

import { revalidatePath } from "next/cache";

import { getActiveMembershipBrandId } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { generatePluginPackage, replyToPluginMakerChat } from "@/features/plugin-maker/generate";
import {
  deletePluginMakerChat,
  deletePluginMakerProject,
  listPluginMakerChats,
  savePluginMakerChats,
  savePluginMakerProject,
} from "@/features/plugin-maker/repository";
import {
  isPluginMakerKind,
  isPluginMakerPlatform,
  isTextProviderId,
  type AccountMakerChat,
  type PluginMakerFile,
} from "@/features/plugin-maker/schema";
import { isDomainError } from "@/lib/errors";
import { logServerError } from "@/lib/logging/server";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { ROUTES } from "@/lib/routes";

export type PluginMakerActionState =
  | {
      ok: true;
      projectId?: string;
      package?: Awaited<ReturnType<typeof generatePluginPackage>>;
      reply?: string;
    }
  | { ok: false; message: string };

function failure(error: unknown, fallback: string): PluginMakerActionState {
  if (isDomainError(error)) return { ok: false, message: error.message };
  const message = error instanceof Error ? error.message : "";
  if (/401|403|api key|unauthorized|invalid_api_key/i.test(message)) {
    return {
      ok: false,
      message: "The selected provider rejected the API key.",
    };
  }
  logServerError({
    label: "[plugin-maker] action failed",
    error,
  });
  return { ok: false, message: fallback };
}

export async function sendPluginMakerChatAction(input: {
  model: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(ROUTES.pluginMaker);
  const rateLimit = await checkRequestRateLimit({
    bucket: "plugin-maker.generate",
    identifiers: [profile.id],
    limit: 40,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) return { ok: false, message: RATE_LIMITED_MESSAGE };

  try {
    const result = await replyToPluginMakerChat(input);
    return {
      ok: true,
      reply: result.reply,
      package: result.package ?? undefined,
    };
  } catch (error) {
    return failure(error, "The message could not be sent.");
  }
}

export async function generatePluginMakerAction(input: {
  kind: string;
  platform: string;
  providerId: string;
  brief: string;
  title?: string;
  model?: string;
}): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(ROUTES.pluginMaker);
  const rateLimit = await checkRequestRateLimit({
    bucket: "plugin-maker.generate",
    identifiers: [profile.id],
    limit: 20,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) return { ok: false, message: RATE_LIMITED_MESSAGE };

  try {
    const generated = await generatePluginPackage(input);
    return { ok: true, package: generated };
  } catch (error) {
    return failure(error, "The provider could not generate this package.");
  }
}

export async function savePluginMakerAction(input: {
  projectId?: string | null;
  kind: string;
  platform: string;
  provider: string;
  model: string;
  brief: string;
  title: string;
  summary: string;
  files: PluginMakerFile[];
}): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(ROUTES.pluginMaker);
  const brandId = await getActiveMembershipBrandId(profile.id);
  if (!brandId) {
    return {
      ok: false,
      message: "Saving needs an active brand. You can still download the package.",
    };
  }
  if (!isPluginMakerKind(input.kind) || !isPluginMakerPlatform(input.platform)) {
    return { ok: false, message: "Choose a skill, plugin, or presentation." };
  }
  if (!isTextProviderId(input.provider)) {
    return { ok: false, message: "Generate the package before saving it." };
  }

  try {
    const projectId = await savePluginMakerProject({
      brandId,
      profileId: profile.id,
      projectId: input.projectId,
      kind: input.kind,
      platform: input.platform,
      provider: input.provider,
      model: input.model,
      brief: input.brief,
      title: input.title,
      summary: input.summary,
      files: input.files,
    });
    revalidatePath(ROUTES.pluginMaker);
    revalidatePath(`${ROUTES.pluginMaker}/${projectId}`);
    revalidatePath(ROUTES.presentationMaker);
    revalidatePath(`${ROUTES.presentationMaker}/${projectId}`);
    return { ok: true, projectId };
  } catch (error) {
    return failure(error, "The package could not be saved.");
  }
}

function missingChatTable(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return message.includes("42P01") || message.includes("plugin_maker_chats");
}

export async function listPluginMakerChatsAction(
  maker: "plugin" | "presentation",
): Promise<{ ok: true; chats: AccountMakerChat[] } | { ok: false; message: string }> {
  const { profile } = await requireUserProfile(
    maker === "presentation" ? ROUTES.presentationMaker : ROUTES.pluginMaker,
  );
  try {
    return { ok: true, chats: await listPluginMakerChats(profile.id, maker) };
  } catch (error) {
    if (missingChatTable(error)) return { ok: true, chats: [] };
    const failed = failure(error, "The chat history could not be loaded.");
    return { ok: false, message: failed.ok ? "The chat history could not be loaded." : failed.message };
  }
}

export async function savePluginMakerChatsAction(input: {
  maker: "plugin" | "presentation";
  chats: AccountMakerChat[];
}): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(
    input.maker === "presentation" ? ROUTES.presentationMaker : ROUTES.pluginMaker,
  );
  const brandId = await getActiveMembershipBrandId(profile.id);
  if (!brandId) return { ok: true };
  try {
    await savePluginMakerChats({
      brandId,
      profileId: profile.id,
      maker: input.maker,
      chats: input.chats,
    });
    revalidatePath(ROUTES.pluginMaker);
    revalidatePath(ROUTES.presentationMaker);
    return { ok: true };
  } catch (error) {
    if (missingChatTable(error)) return { ok: true };
    return failure(error, "The chat history could not be saved.");
  }
}

export async function deletePluginMakerChatAction(
  chatId: string,
): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(ROUTES.pluginMaker);
  try {
    await deletePluginMakerChat(profile.id, chatId);
    revalidatePath(ROUTES.pluginMaker);
    revalidatePath(ROUTES.presentationMaker);
    return { ok: true };
  } catch (error) {
    if (missingChatTable(error)) return { ok: true };
    return failure(error, "The chat could not be deleted.");
  }
}

export async function deletePluginMakerAction(
  projectId: string,
): Promise<PluginMakerActionState> {
  const { profile } = await requireUserProfile(ROUTES.pluginMaker);
  const brandId = await getActiveMembershipBrandId(profile.id);
  if (!brandId) return { ok: false, message: "This package is not in the current brand." };

  try {
    await deletePluginMakerProject(brandId, projectId, profile.id);
    revalidatePath(ROUTES.pluginMaker);
    return { ok: true };
  } catch (error) {
    return failure(error, "The package could not be deleted.");
  }
}
