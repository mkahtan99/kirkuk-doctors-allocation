import { Doctor } from '../types/allocation';

/**
 * Sorts doctors strictly descending by GPA, breaking identical GPAs deterministically
 * by stored `seq` and then normalized ID/name.
 */
export function sortDoctorsByGpaDesc(doctors: Doctor[]): Doctor[] {
  return [...doctors].sort(
    (a, b) => b.gpa - a.gpa || a.seq - b.seq || a.id.localeCompare(b.id)
  );
}

/**
 * Computes each doctor's dynamic 1-based rank (`1..N`) from the GPA-descending list
 * without mutating stored Firestore `seq`, `id`, passwords, or preferences.
 */
export function buildDynamicRankMap(doctors: Doctor[]): Map<string, number> {
  const sorted = sortDoctorsByGpaDesc(doctors);
  const rankMap = new Map<string, number>();
  sorted.forEach((doc, idx) => {
    rankMap.set(doc.id, idx + 1);
  });
  return rankMap;
}
