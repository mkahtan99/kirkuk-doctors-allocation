import { AllocationResult, Doctor } from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';
import { getActiveDoctors } from './doctorStatus';

export const MIN_ALLOWED_PREFERENCES = 1;
export const MIN_DOCTOR_PREFERENCES = 10;
export const MAX_DOCTOR_PREFERENCES = 32;

export function resolveMinPreferences(
  raw: unknown,
  maxAllowed: number = MAX_DOCTOR_PREFERENCES
): number {
  const effectiveMax = Math.max(MIN_ALLOWED_PREFERENCES, Math.floor(maxAllowed));
  const num = Number(raw);
  if (!Number.isFinite(num)) return Math.min(MIN_DOCTOR_PREFERENCES, effectiveMax);
  const rounded = Math.floor(num);
  if (rounded < MIN_ALLOWED_PREFERENCES || rounded > effectiveMax) {
    return Math.min(MIN_DOCTOR_PREFERENCES, effectiveMax);
  }
  return rounded;
}

export function validateMinPreferencesInput(
  raw: unknown,
  maxAllowed: number = MAX_DOCTOR_PREFERENCES
): { valid: true; value: number } | { valid: false; error: string } {
  const effectiveMax = Math.max(MIN_ALLOWED_PREFERENCES, Math.floor(maxAllowed));
  const str = typeof raw === 'string' ? raw.trim() : String(raw ?? '').trim();
  if (!str) {
    return {
      valid: false,
      error: `يرجى إدخال رقم صحيح بين ${MIN_ALLOWED_PREFERENCES} و ${effectiveMax}.`,
    };
  }
  const num = Number(str);
  if (!Number.isInteger(num) || num < MIN_ALLOWED_PREFERENCES || num > effectiveMax) {
    return {
      valid: false,
      error: `يجب أن يكون الحد الأدنى للاختيارات رقماً صحيحاً بين ${MIN_ALLOWED_PREFERENCES} و ${effectiveMax}.`,
    };
  }
  return { valid: true, value: num };
}

export function formatArabicSpecialtiesLabel(count: number): string {
  if (count === 1) return 'اختصاص واحد';
  if (count === 2) return 'اختصاصين';
  if (count >= 3 && count <= 10) return `${count} اختصاصات`;
  return `${count} اختصاصاً`;
}

export function buildMinPreferencesAuditSummary(
  previousMin: number,
  nextMin: number
): string {
  return `تعديل الحد الأدنى لعدد الاختيارات المطلوبة للأطباء من ${previousMin} إلى ${nextMin} اختصاصاً.`;
}

export function canSubmitDoctorPreferences(
  preferences: string[],
  minRequired: number = MIN_DOCTOR_PREFERENCES,
  maxAllowed: number = MAX_DOCTOR_PREFERENCES
): boolean {
  const effectiveMax = Math.max(MIN_ALLOWED_PREFERENCES, Math.floor(maxAllowed));
  const effectiveMin = resolveMinPreferences(minRequired, effectiveMax);
  return (
    preferences.length >= effectiveMin &&
    preferences.length <= effectiveMax
  );
}

export function getCompletedDoctorsSorted(
  doctors: Doctor[],
  allocation: AllocationResult,
  rawQuery = ''
): {
  totalCompletedCount: number;
  filteredCompleted: Doctor[];
} {
  const activeDoctors = getActiveDoctors(doctors);
  const rankMap = buildDynamicRankMap(activeDoctors);
  const completedSorted = sortDoctorsByGpaDesc(
    activeDoctors.filter((doc) => doc.preferences.length > 0)
  );

  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      totalCompletedCount: completedSorted.length,
      filteredCompleted: completedSorted,
    };
  }

  const filteredCompleted = completedSorted.filter((doc) => {
    const alloc = allocation.byDoctorId[doc.id];
    const dynRank = rankMap.get(doc.id) ?? doc.seq;
    const gpaStr = Number(doc.gpa.toFixed(5)).toString();
    return (
      doc.fullName.toLowerCase().includes(q) ||
      String(dynRank).includes(q) ||
      gpaStr.includes(q) ||
      doc.workplace.toLowerCase().includes(q) ||
      (alloc?.specialtyName?.toLowerCase().includes(q) ?? false)
    );
  });

  return {
    totalCompletedCount: completedSorted.length,
    filteredCompleted,
  };
}

export function getPendingDoctorsSorted(
  doctors: Doctor[],
  rawQuery = ''
): {
  totalPendingCount: number;
  filteredPending: Doctor[];
} {
  const activeDoctors = getActiveDoctors(doctors);
  const rankMap = buildDynamicRankMap(activeDoctors);
  const pendingSorted = sortDoctorsByGpaDesc(
    activeDoctors.filter((doc) => !doc.preferences || doc.preferences.length === 0)
  );

  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      totalPendingCount: pendingSorted.length,
      filteredPending: pendingSorted,
    };
  }

  const filteredPending = pendingSorted.filter((doc) => {
    const dynRank = rankMap.get(doc.id) ?? doc.seq;
    const gpaStr = Number(doc.gpa.toFixed(5)).toString();
    return (
      doc.fullName.toLowerCase().includes(q) ||
      String(dynRank).includes(q) ||
      gpaStr.includes(q) ||
      doc.workplace.toLowerCase().includes(q) ||
      doc.residence.toLowerCase().includes(q)
    );
  });

  return {
    totalPendingCount: pendingSorted.length,
    filteredPending,
  };
}
