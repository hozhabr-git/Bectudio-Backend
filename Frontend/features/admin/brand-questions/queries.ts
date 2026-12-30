import "server-only";
import { createDataClient } from "@/lib/backend/data";

export const BRAND_QUESTION_PATTERN = "SHARED_BRAND95_%";
export type BrandQuestion = {
  id: string; section_id: string; key: string; question_text: string;
  help_text: string | null; order_index: number;
};
export type BrandQuestionSection = {
  id: string; title: string; order_index: number; questions: BrandQuestion[];
};

export async function getBrandQuestions(): Promise<BrandQuestionSection[]> {
  const admin = createDataClient();
  const [sections, questions] = await Promise.all([
    admin.from("question_sections").select("id,title,order_index")
      .like("key", BRAND_QUESTION_PATTERN).order("order_index"),
    admin.from("questions").select("id,section_id,key,question_text,help_text,order_index")
      .like("key", BRAND_QUESTION_PATTERN).order("order_index"),
  ]);
  if (sections.error) throw sections.error;
  if (questions.error) throw questions.error;
  return (sections.data ?? []).map(section => ({
    id: String(section.id), title: String(section.title), order_index: Number(section.order_index),
    questions: (questions.data ?? []).filter(question => question.section_id === section.id) as BrandQuestion[],
  }));
}
