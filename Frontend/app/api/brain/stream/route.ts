import { z } from "zod";
import { NextResponse } from "next/server";

import { requireUserProfile } from "@/features/auth/queries";
import {
  computeBrainUsage,
  getUsageFromOpenAIResponse,
  isLLMBrainConfigError,
  openBrandBrainStream,
  toBrandBrainUserErrorMessage,
} from "@/features/agents/brain/llm";
import {
  toBrandBrainDisplaySources,
  normalizeBrandBrainHistory,
  validateBrandBrainPrompt,
} from "@/features/agents/brain/schema";
import {
  finalizeBrandBrainRun,
  isBrandBrainServiceError,
  prepareBrandBrainStream,
} from "@/features/agents/brain/services";
import type { BrandBrainStreamEvent } from "@/features/agents/brain/types";
import { isBudgetExceededError } from "@/features/openrouter/usage";
import { releaseRunUsageReservation } from "@/features/openrouter/usage";
import { logServerError } from "@/lib/logging/server";
import { createAgentOutputStreamSanitizer } from "@/lib/ai/agent-output";
import {
  checkRequestRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/rate-limit";
import { ROUTES } from "@/lib/routes";

export const dynamic = "force-dynamic";

const ENCODER = new TextEncoder();

function encodeEvent(event: BrandBrainStreamEvent): Uint8Array {
  return ENCODER.encode(`${JSON.stringify(event)}\n`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request) {
  const { profile } = await requireUserProfile(ROUTES.brain);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Brand Brain request body is invalid." },
      { status: 400 },
    );
  }

  const payload = isRecord(body) ? body : {};
  const validation = validateBrandBrainPrompt(payload.prompt);

  if (validation.error || !validation.prompt) {
    return NextResponse.json(
      { message: validation.error ?? "Brand Brain prompt is invalid." },
      { status: 400 },
    );
  }

  const rateLimit = await checkRequestRateLimit({
    bucket: "brain.run",
    identifiers: [profile.id],
    limit: 20,
    windowSeconds: 60 * 60,
  });

  if (!rateLimit.allowed) {
    return NextResponse.json({ message: RATE_LIMITED_MESSAGE }, { status: 429 });
  }

  const attachment = z.object({ name: z.string().min(1).max(200), content: z.string().min(1).max(60000) }).nullable().optional().safeParse(payload.attachment);
  if (!attachment.success) return NextResponse.json({ message: "Invalid attachment. Please import the file again." }, { status: 400 });
  const prompt = attachment.data ? `${validation.prompt}\n\n<reference-file name=${JSON.stringify(attachment.data.name)}>\n${attachment.data.content}\n</reference-file>` : validation.prompt;
  const history = normalizeBrandBrainHistory(payload.history);
  const sessionId = typeof payload.sessionId === "string" && payload.sessionId.length > 0
    ? payload.sessionId
    : null;

  // Gate, budget-check, and retrieve before opening the stream so access errors
  // surface as a normal HTTP status the client can show inline.
  let plan;
  try {
    plan = await prepareBrandBrainStream({ profile, prompt, history, retrievalQuery: validation.prompt });
  } catch (error) {
    if (
      isBudgetExceededError(error) ||
      isBrandBrainServiceError(error) ||
      isLLMBrainConfigError(error)
    ) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    logServerError({
      label: "[brand-brain] stream prepare failed",
      error,
      metadata: { profileId: profile.id },
    });
    return NextResponse.json(
      { message: "Brand Brain could not complete this request." },
      { status: 500 },
    );
  }

  const providerAbort = new AbortController();
  request.signal.addEventListener("abort", () => providerAbort.abort(), {
    once: true,
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = "";
      let promptTokens = 0;
      let completionTokens = 0;
      let responseId = "";
      let stage = "provider";
      const outputSanitizer = createAgentOutputStreamSanitizer();

      try {
        const completion = await openBrandBrainStream({
          brandId: plan.brandId,
          vectorStoreId: plan.vectorStoreId,
          model: plan.model,
          messages: plan.messages,
          instruction: plan.instruction,
          prompt,
          history,
          knowledgeContext: plan.knowledgeContext,
          signal: providerAbort.signal,
        });

        for await (const event of completion) {
          if (event.type === "response.output_text.delta" && event.delta) {
            const visibleDelta = outputSanitizer.push(event.delta);
            answer += visibleDelta;
            if (visibleDelta) {
              controller.enqueue(encodeEvent({ type: "delta", text: visibleDelta }));
            }
            continue;
          }

          if (event.type === "response.completed") {
            responseId = event.response.id ?? responseId;
            const usage = getUsageFromOpenAIResponse(event.response);
            promptTokens = usage.promptTokens;
            completionTokens = usage.completionTokens;
            continue;
          }

          if (event.type === "response.failed") {
            throw new Error(
              event.response.error?.message ?? "OpenAI response failed.",
            );
          }

          if (event.type === "error") {
            throw new Error(event.message);
          }
        }

        const finalVisibleText = outputSanitizer.flush();
        answer += finalVisibleText;
        if (finalVisibleText) {
          controller.enqueue(encodeEvent({ type: "delta", text: finalVisibleText }));
        }

        const trimmedAnswer = answer.trim();
        if (!trimmedAnswer) {
          await releaseRunUsageReservation(plan.reservation).catch(
            () => undefined,
          );
          controller.enqueue(
            encodeEvent({
              type: "error",
              message: "Brand Brain did not return an answer.",
            }),
          );
          controller.close();
          return;
        }

        // Persist only after the answer is fully streamed so the stored run,
        // usage ledger, and audit trail match what the user actually received.
        const estimatedUsage = computeBrainUsage({
          model: plan.model,
          promptTokens,
          completionTokens,
          fileSearchCalls: 0,
        });
        const retrievedSources = plan.retrievedSources;
        const displaySources = toBrandBrainDisplaySources(retrievedSources);
        stage = "persistence";
        const runId = await finalizeBrandBrainRun({
          profile,
          brandId: plan.brandId,
          agentId: plan.agentId,
          model: plan.model,
          prompt,
          answer: trimmedAnswer,
          responseId: responseId || `openai-${Date.now()}`,
          retrievedSources,
          usage: estimatedUsage,
          reservation: plan.reservation,
          latencyMs: Math.max(0, Date.now() - plan.startedAt),
          sessionId,
        });

        controller.enqueue(
          encodeEvent({
            type: "done",
            runId,
            sources: displaySources,
            model: plan.model,
            provider: plan.model.includes("/") ? "OpenRouter" : "OpenAI",
          }),
        );
        controller.close();
      } catch (error) {
        await releaseRunUsageReservation(plan.reservation).catch(
          () => undefined,
        );
        const providerMessage = toBrandBrainUserErrorMessage(error, plan.model);
        logServerError({
          label: "[brand-brain] stream failed",
          error,
          metadata: { profileId: profile.id, model: plan.model, stage },
        });
        controller.enqueue(
          encodeEvent({
            type: "error",
            message:
              providerMessage ?? "Brand Brain could not complete this request.",
          }),
        );
        controller.close();
      }
    },
    cancel() {
      providerAbort.abort();
      void releaseRunUsageReservation(plan.reservation).catch(() => undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
