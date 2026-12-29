import { updateNoteContribution } from '../src/components/intake/note-contributions';

describe('Note contribution provenance', () => {
  it('removes one note while preserving the original and other notes', () => {
    const first = updateNoteContribution({ text: 'PDF answer' }, 'first', 'Purple');
    const second = updateNoteContribution(first,'second','Warm lighting');
    const removed = updateNoteContribution(second,'first');
    expect(removed.text).toContain('PDF answer');
    expect(removed.text).toContain('Warm lighting');
    expect(removed.text).not.toContain('Purple');
    expect(updateNoteContribution(removed,'second')).toEqual({ text:'PDF answer' });
  });
  it('replaces its own contribution without duplicating it', () => {
    const result = updateNoteContribution(updateNoteContribution({text:'Base'},'note','Old'),'note','New');
    expect(result.ownerNoteContributions).toEqual([{noteId:'note',text:'New',operation:'append'}]);
    expect(result.text).not.toContain('Old');
  });
  it('replays replace and clear commands and can undo each without losing other changes', () => {
    const replaced = updateNoteContribution({text:'Purple'},'replace','Blue','replace');
    expect(replaced.text).toBe('Blue');
    const cleared = updateNoteContribution(replaced,'clear','','clear');
    expect(cleared.text).toBe('');
    expect(updateNoteContribution(cleared,'clear').text).toBe('Blue');
    expect(updateNoteContribution(updateNoteContribution(cleared,'clear'),'replace')).toEqual({text:'Purple'});
    expect(updateNoteContribution(cleared,'replace').text).toBe('');
  });
  it('preserves a manually rewritten answer after its metadata was detached', () => {
    expect(updateNoteContribution({text:'Manual decision'},'deleted-note')).toEqual({text:'Manual decision'});
  });
});
