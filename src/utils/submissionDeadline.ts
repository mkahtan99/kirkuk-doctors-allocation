import { SystemSettings } from '../types/allocation';

export const AUTO_CLOSE_AUDIT_TITLE = 'إغلاق تلقائي للتقديم بانتهاء الوقت المحدد';

export interface CountdownParts {
  isValid: boolean;
  isExpired: boolean;
  totalRemainingMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Validates and normalizes an incoming deadline value from Firestore or UI into an ISO string or null.
 */
export const sanitizeSubmissionDeadline = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
};

/**
 * Converts an HTML `<input type="datetime-local">` value (`YYYY-MM-DDTHH:mm`) to an ISO string
 * and ensures it is strictly in the future relative to `nowMs`.
 */
export const parseLocalDateTimeInputToIso = (
  localValue: string,
  nowMs: number = Date.now()
): { valid: true; iso: string } | { valid: false; error: string } => {
  const trimmed = localValue.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'يرجى تحديد تاريخ ووقت الإغلاق أولاً.',
    };
  }
  const parsed = new Date(trimmed);
  const ms = parsed.getTime();
  if (!Number.isFinite(ms)) {
    return {
      valid: false,
      error: 'صيغة التاريخ أو الوقت غير صالحة.',
    };
  }
  if (ms <= nowMs + 5000) {
    return {
      valid: false,
      error: 'يجب أن يكون موعد إغلاق التقديم في المستقبل (بعد الوقت الحالي).',
    };
  }
  return { valid: true, iso: parsed.toISOString() };
};

/**
 * Formats an ISO timestamp into the local `YYYY-MM-DDTHH:mm` string expected by `datetime-local`.
 */
export const formatIsoToLocalDateTimeInput = (iso: string | null | undefined): string => {
  const clean = sanitizeSubmissionDeadline(iso);
  if (!clean) return '';
  const d = new Date(clean);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Formats an ISO deadline cleanly in Arabic (Iraq) for public banners and audit logs.
 */
export const formatDeadlineDisplayAr = (iso: string): string => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return iso.replace('T', ' ').slice(0, 16);
  }
};

/**
 * Computes remaining days, hours, minutes, and seconds until `deadlineIso` relative to `nowMs`.
 */
export const computeCountdownParts = (
  deadlineIso: string | null | undefined,
  nowMs: number = Date.now()
): CountdownParts => {
  const clean = sanitizeSubmissionDeadline(deadlineIso);
  if (!clean) {
    return {
      isValid: false,
      isExpired: false,
      totalRemainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }
  const targetMs = Date.parse(clean);
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      isValid: true,
      isExpired: true,
      totalRemainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    isValid: true,
    isExpired: false,
    totalRemainingMs: diffMs,
    days,
    hours,
    minutes,
    seconds,
  };
};

/**
 * Countdown banner is shown publicly when submission is open, not finalized, and a valid deadline is set.
 */
export const shouldShowCountdownBanner = (
  settings: Pick<SystemSettings, 'submissionOpen' | 'isFinalized' | 'submissionDeadline'>
): boolean => {
  if (!settings.submissionOpen || settings.isFinalized) return false;
  return sanitizeSubmissionDeadline(settings.submissionDeadline) !== null;
};

/**
 * Returns true when submission is still marked open, not finalized, and the scheduled deadline has been reached.
 */
export const shouldTriggerAutoClose = (
  settings: Pick<SystemSettings, 'submissionOpen' | 'isFinalized' | 'submissionDeadline'>,
  nowMs: number = Date.now()
): boolean => {
  if (!settings.submissionOpen || settings.isFinalized) return false;
  const clean = sanitizeSubmissionDeadline(settings.submissionDeadline);
  if (!clean) return false;
  return nowMs >= Date.parse(clean);
};

/**
 * Effective open status for quick stats and client-side guards.
 */
export const isSubmissionEffectivelyOpen = (
  settings: Pick<SystemSettings, 'submissionOpen' | 'isFinalized' | 'submissionDeadline'>,
  nowMs: number = Date.now()
): boolean => {
  if (!settings.submissionOpen || settings.isFinalized) return false;
  const clean = sanitizeSubmissionDeadline(settings.submissionDeadline);
  if (clean && nowMs >= Date.parse(clean)) return false;
  return true;
};

/**
 * Builds a deterministic Firestore document ID for the auto-close audit log so concurrent clients
 * closing the exact same deadline never produce duplicate audit entries.
 */
export const buildAutoCloseAuditLogId = (deadlineIso: string): string => {
  const ms = Date.parse(deadlineIso);
  const suffix = Number.isFinite(ms) ? String(ms) : String(Date.now());
  return `log_auto_close_${suffix}`;
};

export const buildAutoCloseAuditSummary = (deadlineIso: string): string =>
  `${AUTO_CLOSE_AUDIT_TITLE} (${formatDeadlineDisplayAr(deadlineIso)}).`;

export const buildDeadlineAuditSummary = (deadlineIso: string | null): string =>
  deadlineIso
    ? `تحديد موعد الإغلاق التلقائي للتقديم: ${formatDeadlineDisplayAr(deadlineIso)}.`
    : 'إلغاء مؤقت الإغلاق التلقائي للتقديم (العودة للتحكم اليدوي).';
