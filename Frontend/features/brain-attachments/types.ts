import type { OwnerNoteAttachment } from "@/features/brand-owner-note/history-types";
export const brainAttachmentKinds = [
  "character",
  "logo",
  "product",
  "pattern",
  "scale",
  "reference",
  "document",
] as const;
export type BrainAttachmentKind = (typeof brainAttachmentKinds)[number];
export type BrainAttachment = {
  id: string;
  brandId: string;
  questionId: string | null;
  title: string;
  kind: BrainAttachmentKind;
  description: string;
  extractedText: string;
  file: OwnerNoteAttachment;
  revision: number;
  createdAt: string;
  updatedAt: string;
};
export const attachmentKindLabels: Record<
  BrainAttachmentKind,
  { fa: string; en: string }
> = {
  character: { fa: "کاراکتر", en: "Character" },
  logo: { fa: "لوگو", en: "Logo" },
  product: { fa: "محصول", en: "Product" },
  pattern: { fa: "پترن", en: "Pattern" },
  scale: { fa: "ابعاد و مقیاس", en: "Dimensions & scale" },
  reference: { fa: "مرجع تصویری", en: "Visual reference" },
  document: { fa: "سند و متن", en: "Document" },
};
