import { QuickNote, quickNoteApplies } from './quick-notes.types';

describe('Quick-note prices', () => {
  it('defaults legacy cached notes to free and keeps returned prices', () => {
    expect(new QuickNote({ id: 1, label: 'بدون شکر' }).price).toBe(0);
    expect(new QuickNote({ id: 2, label: 'شیر اضافه', price: 20000 }).price).toBe(20000);
  });

  it('keeps category scoping for priced notes', () => {
    const note = new QuickNote({ price: 20000, categoryIds: [3] });
    expect(quickNoteApplies(note, 3)).toBe(true);
    expect(quickNoteApplies(note, 4)).toBe(false);
    expect(quickNoteApplies(note, null)).toBe(false);
    expect(quickNoteApplies(new QuickNote({ price: 20000 }), null)).toBe(true);
  });
});
