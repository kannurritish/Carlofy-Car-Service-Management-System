/**
 * Single configurable UTR pattern: currently exactly 12 digits.
 * Can be relaxed to /^[A-Za-z0-9]{12,22}$/ if alphanumeric references are needed.
 */
export const UTR_PATTERN = /^[0-9]{12}$/;

export const isUpiMethod = (method: string): boolean => method !== 'CASH';

export const validateUtr = (method: string, rawUtr: string): string | null => {
  if (!isUpiMethod(method)) return null;
  const trimmed = rawUtr.trim();
  if (!trimmed) {
    return 'UPI Reference / UTR is required for UPI payments.';
  }
  if (!UTR_PATTERN.test(trimmed)) {
    return 'Enter a valid 12-digit UPI Reference / UTR.';
  }
  return null;
};
