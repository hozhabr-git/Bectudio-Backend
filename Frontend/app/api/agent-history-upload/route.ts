import { getCurrentUser } from "@/features/auth/queries";
import { HISTORY_UPLOAD_MAX_BYTES } from "@/features/agents/runs/history-upload";
import { saveUploadedHistoryImage } from "@/features/agents/runs/save-history-upload";
import { logServerError } from "@/lib/logging/server";
import { checkRequestRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = HISTORY_UPLOAD_MAX_BYTES + 64 * 1024;

function failure(message: string, status: number) {
  return Response.json({ ok: false, message }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (origin && new URL(origin).host !== (request.headers.get("host") ?? new URL(request.url).host)) {
      return failure("Invalid origin.", 403);
    }
  } catch {
    return failure("Invalid origin.", 403);
  }

  const user = await getCurrentUser();
  if (!user) return failure("Sign in to upload an image.", 401);
  const limit = await checkRequestRateLimit({
    bucket: "file.upload",
    identifiers: ["agent-history", user.id],
    limit: 60,
    windowSeconds: 3600,
  });
  if (!limit.allowed) return failure(RATE_LIMITED_MESSAGE, 429);

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\b/i.test(contentType)) {
    return failure("Choose an image to upload.", 400);
  }
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    return failure("Use an image under 12 MB.", 413);
  }

  let form: FormData;
  try {
    // Bound the bytes actually received, including requests without Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return failure("Choose an image to upload.", 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.length;
        if (length > MAX_REQUEST_BYTES) {
          await reader.cancel();
          return failure("Use an image under 12 MB.", 413);
        }
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    form = await new Response(new Uint8Array(Buffer.concat(chunks)), {
      headers: { "Content-Type": contentType },
    }).formData();
  } catch {
    return failure("This image could not be read.", 400);
  }

  const file = form.get("file");
  const agentId = form.get("agentId");
  if (!(file instanceof File) || typeof agentId !== "string") {
    return failure("Choose an image and a studio.", 400);
  }
  if (file.size > HISTORY_UPLOAD_MAX_BYTES) {
    return failure("Use an image under 12 MB.", 413);
  }
  try {
    const result = await saveUploadedHistoryImage({
      agentId,
      mediaType: file.type,
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    return Response.json(result, {
      status: result.ok ? 200 : 400,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    logServerError({ label: "agent-history.upload", error, metadata: { userId: user.id } });
    return failure("This image could not be added to history.", 500);
  }
}
