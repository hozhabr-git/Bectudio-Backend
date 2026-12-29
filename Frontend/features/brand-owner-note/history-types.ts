export type OwnerNoteAttachment = { id: string; name: string; mimeType: string; size: number };
export type OwnerNoteRecord = {
  id: string; brandId: string; text: string; source: "text" | "voice" | "attachment" | "mixed";
  sourceText: string; attachments: OwnerNoteAttachment[];
  matches: Array<{ questionId: string; questionText: string; text: string; before: string; after: string; operation?: 'append' | 'replace' | 'clear'; evidence?: string }>;
  status: "PENDING" | "APPLIED" | "UNMATCHED" | "FAILED";
  error: string | null; revision: number; createdAt: string; updatedAt: string;
  reply?: string;
};
export type OwnerNoteHistory = { items: OwnerNoteRecord[]; total: number };
