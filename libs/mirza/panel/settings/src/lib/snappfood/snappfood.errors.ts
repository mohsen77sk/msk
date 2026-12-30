import type { FailureReason } from './snappfood.types';

export const orderReasons: Record<FailureReason, string> = {
  MIRZA_UNREACHABLE: 'ارتباط با میرزا قطع شد و سفارش ثبت نشد.',
  PRODUCT_MAPPING_MISSING: 'بعضی از محصولات این سفارش به میرزا وصل نشده‌اند و سفارش ثبت نشد.',
  SNAPPFOOD_UNAVAILABLE: 'اسنپ‌فود در دسترس نبود و سفارش دریافت نشد.',
  REJECTED_BY_MIRZA: 'میرزا اطلاعات این سفارش را نپذیرفت و سفارش ثبت نشد.',
  SETTINGS_MISSING: 'تنظیمات دریافت سفارش کامل نبود و سفارش در میرزا ثبت نشد.',
  OTHER: 'سفارش در میرزا ثبت نشد و دلیل دقیق آن مشخص نیست.',
};

export const snappfoodErrors: Record<string, string> = {
  ...orderReasons,
  SYNC_FAILED: 'آخرین دریافت سفارش‌ها ناموفق بود. دوباره تلاش کنید.',
  ACCOUNT_BUSY: 'همین الان یک دریافت در حال انجام است',
  ACCOUNT_NOT_ACTIVE: 'برای دریافت سفارش‌ها، ابتدا اتصال را فعال کنید.',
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
