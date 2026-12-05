import { AllocationResult, Doctor } from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';
import { getActiveDoctors } from './doctorStatus';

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
