import "server-only";
import { backendFetch } from "@/lib/backend/api";
import { getOpenRouterClientForBrand, getOpenRouterModel } from "@/lib/openrouter/client";
import type { BrainAttachment } from "@/features/brain-attachments/types";
import { buildBrainAttachmentKnowledge } from "@/features/brain-attachments/knowledge";
import type { IntakePageData } from "@/features/questionnaire/types";
import type { OwnerNoteRecord, OwnerNoteHistory } from "./history-types";
import { extractOwnerAttachment } from "./attachments";
import { ownerCommandInstruction, ownerCommandResponseFormat, validateOwnerCommands } from "./commands";

export async function processOwnerNote(brandId: string, token: string, note: OwnerNoteRecord) {
  const endpoint = `brands/${brandId}/owner-notes/${note.id}/process`;
  let sourceText = note.text;
  try {
    for (const attachment of note.attachments) {
      sourceText += `\n\n[${attachment.name}]\n${await extractOwnerAttachment(brandId, attachment)}`;
    }
    if (sourceText.length > 60000) throw new Error("مجموع متن ملاحظه و پیوست‌ها بیش از ۶۰٬۰۰۰ نویسه است؛ آن را به چند ملاحظه تقسیم کنید.");
    const page = await backendFetch<IntakePageData>(`brands/${brandId}/intake/page`, { token });
    if (!page.ok || !page.data) throw new Error("پرسشنامه قابل دسترسی نیست؛ دوباره تلاش کنید.");
    const questions = page.data.sections.flatMap(section => section.questions.map(question => ({ id: question.id, text: question.questionText, section: section.title, answer: String(page.data!.answers[question.id] ?? "") })));
    const history = await backendFetch<OwnerNoteHistory>(`brands/${brandId}/owner-notes`, { token });
    const conversation = (history.data?.items ?? []).filter(item => item.id !== note.id).slice(0,6).reverse().map(item => ({ command:item.text, reply:item.reply ?? "" }));
    const assets = await backendFetch<BrainAttachment[]>(`brands/${brandId}/brain-attachments`,{token});
    if (!assets.ok || !assets.data) throw new Error("پیوست‌های مغز برند قابل دسترسی نیستند؛ دوباره تلاش کنید.");
    const brainReferences = buildBrainAttachmentKnowledge(assets.data,brandId,note.text).context;
    const client = await getOpenRouterClientForBrand(brandId);
    const result = await client.chat.completions.create({
      model: getOpenRouterModel(),
      response_format: {
        ...ownerCommandResponseFormat,
        json_schema: {
          ...ownerCommandResponseFormat.json_schema,
          schema: {
            ...ownerCommandResponseFormat.json_schema.schema,
            properties: {
              ...ownerCommandResponseFormat.json_schema.schema.properties,
              matches: { type: "array", items: {
                ...ownerCommandResponseFormat.json_schema.schema.properties.matches.items,
                properties: {
                  ...ownerCommandResponseFormat.json_schema.schema.properties.matches.items.properties,
                  questionId: { type: "string", enum: questions.map(question => question.id) },
                },
              } },
            },
          },
        },
      },
      ...{ provider: { require_parameters: true } },
      messages: [{ role: "system", content: ownerCommandInstruction }, { role: "user", content: JSON.stringify({ questions, brainReferences, conversation, ownerCommand:note.text, sourceText }) }],
      max_tokens: 22000,
    }, { timeout: 90000, maxRetries: 0 });
    if (result.choices[0]?.finish_reason === "length") throw new Error("پاسخ پردازش کامل نشد؛ متن را کوتاه‌تر کنید و دوباره تلاش کنید.");
    let output: unknown;
    try { output = JSON.parse(result.choices[0]?.message?.content ?? "{}"); }
    catch { throw new Error("پاسخ پردازش ساختار معتبر نداشت؛ دستور ذخیره شد. دوباره تلاش کنید."); }
    const { matches, reply } = validateOwnerCommands(output, sourceText, questions);
    const applied = await backendFetch<OwnerNoteRecord>(endpoint, { token, method: "POST", body: JSON.stringify({ revision: note.revision, sourceText, matches, reply }) });
    if (!applied.ok || !applied.data) throw new Error(`Apply failed (${applied.status}): ${applied.message}`);
    return applied.data;
  } catch (error) {
    console.error("owner-note.processing", { noteId: note.id, reason: error instanceof Error ? error.message : "Unknown processing error" });
    // The original note and files remain durable and can be retried or edited.
    const message = error instanceof Error && /[\u0600-\u06ff]/.test(error.message) ? error.message.slice(0,300) : "پردازش خودکار انجام نشد. ملاحظه ذخیره شده است؛ دوباره تلاش کنید.";
    const failed = await backendFetch<OwnerNoteRecord>(endpoint, { token, method: "POST", body: JSON.stringify({ revision: note.revision, sourceText: sourceText.slice(0,60000), matches: [], error: message }) });
    if (failed.ok && failed.data) return failed.data;
    console.error("owner-note.status-save", { noteId: note.id, status: failed.status, message: failed.message });
    const latest = await backendFetch<OwnerNoteRecord>(`brands/${brandId}/owner-notes/${note.id}`, { token });
    if (latest.ok && latest.data) return latest.data;
    throw new Error(message);
  }
}
