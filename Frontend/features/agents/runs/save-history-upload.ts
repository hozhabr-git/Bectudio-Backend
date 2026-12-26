import { revalidatePath } from "next/cache";

import { getBrandAccessSummaryForProfile } from "@/features/access/queries";
import { requireUserProfile } from "@/features/auth/queries";
import { HISTORY_UPLOAD_MAX_BYTES } from "@/features/agents/runs/history-upload";
import {
  deleteAgentMedia,
  uploadAgentHistoryImage,
} from "@/features/agents/runs/image-storage";
import { agentRunProvider } from "@/features/agents/runs/schema";
import { logServerError } from "@/lib/logging/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationInSchemaCacheError,
  isMissingTableError,
} from "@/lib/supabase/errors";

const HISTORY_UPLOAD_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function saveUploadedHistoryImage(input: {
  agentId?: string;
  mediaType?: string;
  bytes: Buffer;
}): Promise<
  | { ok: true; path: string; runId: string; createdAt: string }
  | { ok: false; message: string }
> {
  const agentId = input.agentId?.trim() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) {
    return { ok: false, message: "This image could not be added to history." };
  }
  const mediaType = input.mediaType?.trim() ?? "";
  if (!HISTORY_UPLOAD_TYPES.has(mediaType)) {
    return { ok: false, message: "Upload a PNG, JPEG, or WebP image." };
  }
  if (input.bytes.length === 0 || input.bytes.length > HISTORY_UPLOAD_MAX_BYTES) {
    return { ok: false, message: "Use an image under 12 MB." };
  }

  const { profile } = await requireUserProfile("/agents");
  const access = await getBrandAccessSummaryForProfile(profile.id);
  if (!access.brandId) {
    return { ok: false, message: "Active brand access is required." };
  }

  const admin = createAdminClient();
  const { data: agentRow, error: agentError } = await admin
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .maybeSingle();
  if (agentError || !agentRow) {
    return { ok: false, message: "This image could not be added to history." };
  }

  const { data: run, error: insertError } = await admin
    .from("agent_runs")
    .insert({
      brand_id: access.brandId,
      agent_id: agentId,
      user_id: profile.id,
      input: {
        prompt: "Uploaded image",
        prompt_hidden: true,
        uploaded_image: true,
      },
      output: {
        answer: "",
        response_id: `upload-${Date.now()}`,
      },
      provider: agentRunProvider,
      model: "upload",
      retrieved_sources: [],
      cost: null,
      latency_ms: 0,
    })
    .select("id, created_at")
    .single();
  if (insertError || !run?.id) {
    logServerError({
      label: "[agent-runs] upload history image failed",
      error: insertError,
      metadata: { profileId: profile.id, brandId: access.brandId },
    });
    return { ok: false, message: "This image could not be added to history." };
  }

  const storagePath = `${access.brandId}/${run.id}/0.jpg`;
  try {
    await uploadAgentHistoryImage({
      storagePath,
      imageBytes: input.bytes,
    });
    const { error: outputError } = await admin
      .from("agent_runs")
      .update({
        output: {
          answer: "",
          response_id: `upload-${Date.now()}`,
          image_paths: [storagePath],
          uploaded_image: true,
        },
      })
      .eq("id", run.id);
    if (outputError) throw outputError;
    const { error: pinError } = await admin.from("agent_generated_media_pins").upsert(
      {
        brand_id: access.brandId,
        agent_id: agentId,
        storage_path: storagePath,
        pinned_by: profile.id,
        pinned_at: new Date().toISOString(),
      },
      { onConflict: "brand_id,agent_id,storage_path" },
    );
    if (
      pinError &&
      !isMissingTableError(pinError) &&
      !isMissingRelationInSchemaCacheError(pinError)
    ) {
      throw pinError;
    }
  } catch (error) {
    logServerError({
      label: "[agent-runs] upload history image failed",
      error,
      metadata: { profileId: profile.id, brandId: access.brandId, runId: run.id },
    });
    await admin.from("agent_runs").delete().eq("id", run.id);
    try {
      await deleteAgentMedia(storagePath);
    } catch {
      // The image may not have reached storage.
    }
    return { ok: false, message: "This image could not be added to history." };
  }

  revalidatePath("/agents");
  return {
    ok: true,
    path: storagePath,
    runId: run.id,
    createdAt: run.created_at ?? new Date().toISOString(),
  };
}
