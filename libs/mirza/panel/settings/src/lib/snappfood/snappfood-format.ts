/** Preserve identifiers and money formatting, changing only the displayed digits. */
export function persianDigits(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}

const tehran = 'Asia/Tehran';
const gregorianInTehran = new Intl.DateTimeFormat('en', {
  timeZone: tehran,
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const jalaliDay = new Intl.DateTimeFormat('fa-IR', { timeZone: tehran, month: 'long', day: 'numeric' });
const tehranClock = new Intl.DateTimeFormat('fa-IR', {
  timeZone: tehran,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function orderDayLabel(instant: string): string {
  return jalaliDay.format(new Date(instant));
}

export function failureTime(instant: string): string {
  return `${orderDayLabel(instant)}، ساعت ${tehranClock.format(new Date(instant))}`;
}

// The Material adapter represents a chosen calendar day with a browser-local Date.
export function tehranPickerDate(instant: Date): Date {
  const parts = gregorianInTehran.formatToParts(instant);
  const field = (name: 'year' | 'month' | 'day') => Number(parts.find((part) => part.type === name)?.value);
  return new Date(field('year'), field('month') - 1, field('day'));
}

export function earliestResyncDay(today: Date): Date {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 120);
}

export function selectedGregorianDay(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}
