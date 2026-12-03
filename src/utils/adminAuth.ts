import { SystemSettings } from '../types/allocation';

export const DEFAULT_ADMIN_PASSWORD = 'admin';
export const MIN_ADMIN_PASSWORD_LENGTH = 6;

export interface AdminConfigDocShape {
  adminPassword?: unknown;
  settings?: Partial<SystemSettings>;
}

/**
 * Resolves the effective admin password from a Firestore `system/config` document.
 * Falls back to `'admin'` temporarily if no password field has been stored yet.
 */
export function resolveAdminPasswordFromDoc(
  data?: AdminConfigDocShape | null
): string {
  if (typeof data?.adminPassword === 'string' && data.adminPassword.trim().length > 0) {
    return data.adminPassword.trim();
  }
  const nested = data?.settings?.adminPassword;
  if (typeof nested === 'string' && nested.trim().length > 0) {
    return nested.trim();
  }
  return DEFAULT_ADMIN_PASSWORD;
}

export interface PasswordChangeValidationResult {
  valid: boolean;
  error?: string;
}

export function validateAdminPasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordChangeValidationResult {
  const current = input.currentPassword.trim();
  const next = input.newPassword.trim();
  const confirm = input.confirmPassword.trim();

  if (!current || !next || !confirm) {
    return {
      valid: false,
      error: 'يرجى تعبئة جميع حقول كلمة المرور.',
    };
  }

  if (next.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `يجب أن لا تقل كلمة المرور الجديدة عن ${MIN_ADMIN_PASSWORD_LENGTH} أحرف أو أرقام.`,
    };
  }

  if (next !== confirm) {
    return {
      valid: false,
      error: 'كلمة المرور الجديدة وتأكيدها غير متطابقتين.',
    };
  }

  if (next === current) {
    return {
      valid: false,
      error: 'يجب أن تختلف كلمة المرور الجديدة عن كلمة المرور الحالية.',
    };
  }

  return { valid: true };
}
