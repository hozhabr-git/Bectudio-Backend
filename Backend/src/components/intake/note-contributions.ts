export type NoteOperation = 'append' | 'replace' | 'clear';
export type NoteAnswer = {
  text?: string;
  ownerNoteBase?: string;
  ownerNoteContributions?: Array<{ noteId: string; text: string; operation?: NoteOperation }>;
};

/** Manual saves discard provenance. Later note edits must not overwrite those edits. */
export function updateNoteContribution(value: NoteAnswer | null, noteId: string, text?: string, operation: NoteOperation = 'append'): NoteAnswer {
  const previous = value ?? {};
  const contributions = (previous.ownerNoteContributions ?? []).filter(item => item.noteId !== noteId);
  if (text !== undefined && (text.trim() || operation === 'clear')) contributions.push({ noteId, text: text.trim(), operation });
  const base = previous.ownerNoteBase ?? previous.text ?? '';
  if (!contributions.length) return { text: base };
  return {
    text: contributions.reduce((current, item) => item.operation === 'clear' ? '' : item.operation === 'replace' ? item.text : [current.trim(), 'ملاحظات تکمیلی صاحب برند:', item.text].filter(Boolean).join('\n\n'), base),
    ownerNoteBase: base, ownerNoteContributions: contributions,
  };
}
