import { AllocationResult, Doctor } from '../types/allocation';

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
  const completedSorted = doctors
    .filter((doc) => doc.preferences.length > 0)
    .sort((a, b) => b.gpa - a.gpa || a.seq - b.seq);

  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      totalCompletedCount: completedSorted.length,
      filteredCompleted: completedSorted,
    };
  }

  const filteredCompleted = completedSorted.filter((doc) => {
    const alloc = allocation.byDoctorId[doc.id];
    return (
      doc.fullName.toLowerCase().includes(q) ||
      String(doc.seq).includes(q) ||
      doc.workplace.toLowerCase().includes(q) ||
      (alloc?.specialtyName?.toLowerCase().includes(q) ?? false)
    );
  });

  return {
    totalCompletedCount: completedSorted.length,
    filteredCompleted,
  };
}
