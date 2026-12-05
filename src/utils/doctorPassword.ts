export const MIN_DOCTOR_PASSWORD_LENGTH = 6;

export interface DoctorPasswordValidationInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  storedPassword?: string;
}

export interface DoctorPasswordValidationResult {
  valid: boolean;
  error?: string;
}

export function validateDoctorPasswordChange(
  input: DoctorPasswordValidationInput
): DoctorPasswordValidationResult {
  const current = input.currentPassword.trim();
  const next = input.newPassword.trim();
  const confirm = input.confirmPassword.trim();

  if (!current || !next || !confirm) {
    return {
      valid: false,
      error: 'يرجى تعبئة جميع حقول كلمة المرور.',
    };
  }

  if (
    typeof input.storedPassword === 'string' &&
    current !== input.storedPassword.trim()
  ) {
    return {
      valid: false,
      error: 'كلمة المرور الحالية غير صحيحة.',
    };
  }

  if (next.length < MIN_DOCTOR_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `يجب أن لا تقل كلمة المرور الجديدة عن ${MIN_DOCTOR_PASSWORD_LENGTH} أحرف أو أرقام.`,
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

/**
 * Generates an audit log summary for a doctor password change.
 * Intentionally excludes any password values for security.
 */
export function buildDoctorPasswordAuditSummary(doctorFullName: string): string {
  const cleanName = doctorFullName.trim() || 'الطبيب';
  return `قام الطبيب (${cleanName}) بتغيير كلمة المرور الخاصة بحسابه في بوابة الطبيب.`;
}
