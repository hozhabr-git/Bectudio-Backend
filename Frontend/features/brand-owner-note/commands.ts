import { z } from "zod";

const commandSchema = z.object({
  reply: z.string().trim().min(1).max(2000),
  matches: z.array(z.object({
    questionId: z.string().uuid(), operation: z.enum(["append", "replace", "clear"]),
    text: z.string().max(20000), evidence: z.string().trim().min(1).max(8000),
    confidence: z.number().min(0).max(1),
  })).max(95),
});
export const ownerCommandResponseFormat = {
  type: "json_schema" as const,
  json_schema: {
    name: "owner_canvas_command", strict: true,
    schema: {
      type: "object", additionalProperties: false, required: ["reply", "matches"],
      properties: {
        reply: { type: "string" },
        matches: { type: "array", items: {
          type: "object", additionalProperties: false,
          required: ["questionId", "operation", "text", "evidence", "confidence"],
          properties: {
            questionId: { type: "string" }, operation: { type: "string", enum: ["append", "replace", "clear"] },
            text: { type: "string" }, evidence: { type: "string" }, confidence: { type: "number" },
          },
        } },
      },
    },
  },
};
export { ownershipConsiderationPrompt as ownerCommandInstruction } from "./ownership-consideration";

export function validateOwnerCommands(raw: unknown, sourceText: string, questions: Array<{id: string; answer: string}>) {
  const parsed = commandSchema.parse(raw);
  const catalog = new Map(questions.map(q => [q.id,q]));
  const seen = new Set<string>();
  const normalized = (text: string) => text.replace(/\s+/g," ").trim();
  const matches = parsed.matches.map(match => {
    const question = catalog.get(match.questionId);
    if (!question || seen.has(match.questionId) || match.confidence < 0.9) {
      console.error("owner-command.target", { knownQuestion:Boolean(question), duplicate:seen.has(match.questionId), confidence:match.confidence });
      throw new Error("دستور مبهم است؛ شماره سؤال و تغییر موردنظر را مشخص کنید.");
    }
    if (!normalized(sourceText).includes(normalized(match.evidence))) throw new Error("تغییر پیشنهادی به دستور فعلی شما مستند نیست.");
    if (match.operation === "clear" ? match.text !== "" : !match.text.trim()) throw new Error("نتیجه دستور معتبر نیست.");
    seen.add(match.questionId);
    return { questionId:match.questionId, operation:match.operation, text:match.text, evidence:match.evidence, expectedText:question.answer };
  });
  if (matches.reduce((n,m)=>n+m.text.length,0)>60000) throw new Error("دستور را به چند تغییر کوچک‌تر تقسیم کنید.");
  return { reply:parsed.reply, matches };
}
