import type { IntakeSectionWithQuestions } from "@/features/questionnaire/types";
export type BrainBrand = { id: string; name: string; industry: string | null };
export type AdminBrainData = {
  session: { id: string; brandId: string; status: string; completionPercent: number };
  sections: IntakeSectionWithQuestions[];
  answers: Record<string, string>;
};
