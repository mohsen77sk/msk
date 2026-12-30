import { failureTime, selectedGregorianDay, tehranPickerDate } from './snappfood-format';

describe('Tehran order days', () => {
  it.each([
    ['2026-12-29T20:29:59Z', '2026-12-29', '۸ دی، ساعت ۲۳:۵۹'],
    ['2026-12-29T20:30:00Z', '2026-12-30', '۹ دی، ساعت ۰۰:۰۰'],
  ])('turns %s into a picker day using Tehran midnight', (iso, day, label) => {
    const local = tehranPickerDate(new Date(iso));
    expect(selectedGregorianDay(local)).toBe(day);
    expect(failureTime(iso)).toBe(label);
  });

  it('preserves the calendar fields picked in the browser even near midnight', () => {
    expect(selectedGregorianDay(new Date(2026, 11, 29, 0, 1))).toBe('2026-12-29');
    expect(selectedGregorianDay(new Date(2026, 11, 29, 23, 59))).toBe('2026-12-29');
  });
});
