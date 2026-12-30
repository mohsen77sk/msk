/** Preserve identifiers and money formatting, changing only the displayed digits. */
export function persianDigits(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}
