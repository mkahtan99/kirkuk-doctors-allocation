import { Specialty, SystemSettings } from '../types/allocation';

export interface TrialSeatDiff {
  specialtyId: string;
  order: number;
  name: string;
  originalSeats: number;
  currentSeats: number;
  delta: number;
}

export interface TrialSeatsSummary {
  diffs: TrialSeatDiff[];
  changedCount: number;
  totalOriginalSeats: number;
  totalCurrentSeats: number;
  totalDelta: number;
}

export function isTrialModeActive(settings: SystemSettings | null | undefined): boolean {
  return Boolean(settings?.isTrialMode);
}

/**
 * Captures a clean, immutable backup map of all specialties' seat counts.
 */
export function buildTrialSeatsBackup(specialties: Specialty[]): Record<string, number> {
  const backup: Record<string, number> = {};
  for (const spec of specialties) {
    backup[spec.id] = Math.max(0, Math.floor(Number(spec.seats) || 0));
  }
  return backup;
}

/**
 * Safely parses `trialSeatsBackup` stored in Firestore `system/config`.
 */
export function sanitizeTrialSeatsBackup(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return null;

  const result: Record<string, number> = {};
  for (const [key, val] of entries) {
    const num = Number(val);
    if (key.trim() && Number.isFinite(num) && num >= 0) {
      result[key] = Math.floor(num);
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Restores every specialty's seat count from the saved trial backup map
 * while preserving names, orders, and tags intact.
 */
export function restoreSpecialtiesFromBackup(
  specialties: Specialty[],
  backup: Record<string, number>
): Specialty[] {
  return specialties.map((spec) => {
    const originalSeats = backup[spec.id];
    if (typeof originalSeats === 'number' && Number.isFinite(originalSeats)) {
      return {
        ...spec,
        seats: Math.max(0, Math.floor(originalSeats)),
      };
    }
    return spec;
  });
}

/**
 * Computes exact per-specialty and aggregate seat differences between the backup
 * and current live specialties during trial mode.
 */
export function computeTrialSeatDiffs(
  specialties: Specialty[],
  backup: Record<string, number> | null | undefined
): TrialSeatsSummary {
  const diffs: TrialSeatDiff[] = [];
  let totalOriginalSeats = 0;
  let totalCurrentSeats = 0;

  for (const spec of specialties) {
    const currentSeats = Math.max(0, Math.floor(Number(spec.seats) || 0));
    const originalSeats =
      backup && typeof backup[spec.id] === 'number'
        ? Math.max(0, Math.floor(backup[spec.id]))
        : currentSeats;

    totalOriginalSeats += originalSeats;
    totalCurrentSeats += currentSeats;

    const delta = currentSeats - originalSeats;
    if (delta !== 0) {
      diffs.push({
        specialtyId: spec.id,
        order: spec.order,
        name: spec.name,
        originalSeats,
        currentSeats,
        delta,
      });
    }
  }

  return {
    diffs,
    changedCount: diffs.length,
    totalOriginalSeats,
    totalCurrentSeats,
    totalDelta: totalCurrentSeats - totalOriginalSeats,
  };
}

export function formatTrialDiffSnippet(diffs: TrialSeatDiff[], maxItems = 6): string {
  if (diffs.length === 0) return 'دون تغيير على أعداد المقاعد';
  const shown = diffs
    .slice(0, maxItems)
    .map((d) => `${d.name}: ${d.originalSeats} → ${d.currentSeats}`)
    .join('، ');
  if (diffs.length > maxItems) {
    return `${shown} (+${diffs.length - maxItems} اختصاصات أخرى)`;
  }
  return shown;
}

export function buildTrialAuditSummary(
  action: 'start' | 'revert' | 'approve',
  summary: TrialSeatsSummary
): string {
  if (action === 'start') {
    return `تفعيل الوضع التجريبي المباشر للمقاعد مع حفظ نسخة احتياطية للمقاعد الأصلية (إجمالي المقاعد الأصلية: ${summary.totalOriginalSeats} مقعداً).`;
  }
  const snippet = formatTrialDiffSnippet(summary.diffs);
  if (action === 'revert') {
    return `إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية للجميع (${summary.changedCount} اختصاصاً أُعيدت لأصلها · إجمالي المقاعد: ${summary.totalOriginalSeats} — ${snippet}).`;
  }
  return `اعتماد التعديل التجريبي للمقاعد نهائياً كوضع رسمي (${summary.changedCount} اختصاصاً مُعدّلاً · إجمالي المقاعد: ${summary.totalOriginalSeats} → ${summary.totalCurrentSeats} — ${snippet}).`;
}
