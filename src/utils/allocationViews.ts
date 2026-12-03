import { AllocationResult, Doctor } from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';

export const MIN_DOCTOR_PREFERENCES = 10;
export const MAX_DOCTOR_PREFERENCES = 32;

export function canSubmitDoctorPreferences(preferences: string[]): boolean {
  return (
    preferences.length >= MIN_DOCTOR_PREFERENCES &&
    preferences.length <= MAX_DOCTOR_PREFERENCES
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
  const rankMap = buildDynamicRankMap(doctors);
  const completedSorted = sortDoctorsByGpaDesc(
    doctors.filter((doc) => doc.preferences.length > 0)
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
    return (
      doc.fullName.toLowerCase().includes(q) ||
      String(dynRank).includes(q) ||
      doc.workplace.toLowerCase().includes(q) ||
      (alloc?.specialtyName?.toLowerCase().includes(q) ?? false)
    );
  });

  return {
    totalCompletedCount: completedSorted.length,
    filteredCompleted,
  };
}
