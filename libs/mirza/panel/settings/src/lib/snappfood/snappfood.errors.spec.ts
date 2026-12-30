import { errorMessage, safeError, snappfoodErrors, orderReasons } from './snappfood.errors';

describe('Snappfood errors', () => {
  it.each([
    'ACCOUNT_BUSY',
    'ACCOUNT_NOT_ACTIVE',
    'SYNC_FAILED',
    ...Object.keys(orderReasons),
    'SERVICE_API_DISABLED',
    'ACCOUNT_NOT_FOUND',
    'VENDOR_MISMATCH',
    'SETUP_INCOMPLETE',
    'INVALID_CREDENTIALS',
    'SNAPPFOOD_RATE_LIMITED',
    'SNAPPFOOD_UNAVAILABLE',
    'VENDOR_NOT_FOUND',
    'VENDOR_ALREADY_CONNECTED',
    'VALIDATION_ERROR',
    'CONNECTOR_UNAVAILABLE',
  ])('translates %s to Persian', (code) => {
    expect(safeError({ error: { code } }).code).toBe(code);
    expect(snappfoodErrors[code]).toMatch(/[آ-ی]/);
    expect(errorMessage(code)).not.toBe(errorMessage('UNKNOWN'));
  });
  it('uses a generic fallback and strips untrusted error data', () => {
    expect(errorMessage('toString')).toBe(errorMessage('unknown'));
    expect(
      safeError({ error: { code: 'unexpected-upstream', message: 'untrusted', missing: ['catalog', 'untrusted'] } }),
    ).toEqual({ code: 'UNKNOWN', missing: ['catalog'] });
    expect(safeError(null)).toEqual({ code: 'UNKNOWN', missing: [] });
  });
});
