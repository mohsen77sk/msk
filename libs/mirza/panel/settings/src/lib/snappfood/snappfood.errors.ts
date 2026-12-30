export const snappfoodErrors: Record<string, string> = {
  SERVICE_API_DISABLED: 'اتصال اسنپ‌فود هنوز فعال نشده است.',
  ACCOUNT_NOT_FOUND: 'این اتصال پیدا نشد. فهرست را تازه کنید.',
  VENDOR_MISMATCH: 'این حساب به فروشگاه قبلی دسترسی ندارد.',
  SETUP_INCOMPLETE: 'راه‌اندازی کامل نیست. مرحله مشخص‌شده را تکمیل کنید.',
  INVALID_CREDENTIALS: 'شماره موبایل یا رمز عبور درست نیست.',
  SNAPPFOOD_RATE_LIMITED: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.',
  SNAPPFOOD_UNAVAILABLE: 'اسنپ‌فود فعلاً در دسترس نیست. کمی بعد تلاش کنید.',
  VENDOR_NOT_FOUND: 'فروشگاه در این حساب اسنپ‌فود پیدا نشد.',
  VENDOR_ALREADY_CONNECTED: 'این فروشگاه قبلاً متصل شده است.',
  VALIDATION_ERROR: 'اطلاعات واردشده را بررسی کنید.',
  CONNECTOR_UNAVAILABLE: 'ارتباط با سرویس اتصال برقرار نشد. دوباره تلاش کنید.',
};

export function errorMessage(code: string | undefined): string {
  return code && Object.prototype.hasOwnProperty.call(snappfoodErrors, code)
    ? snappfoodErrors[code]
    : 'انجام درخواست ممکن نشد. دوباره تلاش کنید.';
}

/** Never retain raw HTTP errors: upstream messages may contain credentials. */
export function safeError(error: unknown): { code: string; missing: string[] } {
  const body = (error as { error?: { code?: unknown; missing?: unknown } })?.error;
  const code =
    typeof body?.code === 'string' && Object.prototype.hasOwnProperty.call(snappfoodErrors, body.code)
      ? body.code
      : 'UNKNOWN';
  const fields = ['paymentTypeId', 'userId', 'inventoryMode', 'mappings', 'catalog'];
  const missing = Array.isArray(body?.missing)
    ? body.missing.filter((value): value is string => fields.includes(value))
    : [];
  return { code, missing };
}
