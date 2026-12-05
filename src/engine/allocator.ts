import {
  AllocationResult,
  Doctor,
  DoctorAllocation,
  Specialty,
  TieConflict,
} from '../types/allocation';
import { getActiveDoctors } from '../utils/doctorStatus';

function formatGpaKey(gpa: number): string {
  return Number(gpa).toFixed(6);
}

/**
 * Pure, deterministic Global Recalculation Engine.
 *
 * Rules:
 * 1. Exclude soft-deactivated doctors (`isActive === false`) completely so any seat they held
 *    is automatically freed and reallocated to the next eligible active doctor.
 * 2. Sort active doctors strictly descending by GPA (no gender quota).
 * 3. Group doctors sharing the exact same GPA into tiers.
 * 4. Award each doctor their highest-ranked preference that still has an open seat.
 * 5. If multiple doctors in the same GPA tier compete for the last remaining seat(s)
 *    of the same specialty (contenders > remainingSeats):
 *    - If an Admin manual tie-break resolution exists covering all current contenders,
 *      award the available seat(s) to the top priority contender(s) and cascade the rest
 *      to their next preferences in subsequent passes of the same GPA tier.
 *    - Otherwise, halt automatic assignment for those contenders, hold the contested seat(s)
 *      so lower-GPA doctors cannot take them, and emit a TieConflict for manual resolution.
 */
export function runGlobalAllocation(
  specialties: Specialty[],
  doctors: Doctor[],
  tieResolutions: Record<string, string[]> = {}
): AllocationResult {
  const activeDoctors = getActiveDoctors(doctors);

  const specialtyMap = new Map<string, Specialty>();
  const remainingSeatsBySpecialty: Record<string, number> = {};
  const heldSeatsBySpecialty: Record<string, number> = {};
  const bySpecialtyId: Record<string, string[]> = {};

  let totalSeats = 0;

  for (const spec of specialties) {
    const cleanSeats = Math.max(0, Math.floor(spec.seats || 0));
    specialtyMap.set(spec.id, spec);
    remainingSeatsBySpecialty[spec.id] = cleanSeats;
    heldSeatsBySpecialty[spec.id] = 0;
    bySpecialtyId[spec.id] = [];
    totalSeats += cleanSeats;
  }

  const byDoctorId: Record<string, DoctorAllocation> = {};
  const waitlistDoctorIds: string[] = [];
  const tiePendingDoctorIds: string[] = [];
  const conflicts: TieConflict[] = [];

  // Group active doctors by exact GPA (rounded to 6 decimal places to avoid float drift)
  const tierMap = new Map<string, Doctor[]>();
  for (const doc of activeDoctors) {
    const key = formatGpaKey(doc.gpa);
    const list = tierMap.get(key);
    if (list) {
      list.push(doc);
    } else {
      tierMap.set(key, [doc]);
    }
  }

  // Sort GPA keys descending
  const sortedGpaKeys = Array.from(tierMap.keys()).sort(
    (a, b) => parseFloat(b) - parseFloat(a)
  );

  for (const gpaKey of sortedGpaKeys) {
    // Sort within tier deterministically by seq ascending
    let pool = [...(tierMap.get(gpaKey) || [])].sort((a, b) => a.seq - b.seq);

    while (pool.length > 0) {
      // Find each doctor's highest available specialty
      const nextBySpec = new Map<string, { doctor: Doctor; choiceRank: number }[]>();
      const noChoiceDoctors: Doctor[] = [];

      for (const doc of pool) {
        let foundSpecId: string | null = null;
        let foundRank: number | null = null;

        for (let i = 0; i < doc.preferences.length; i++) {
          const prefId = doc.preferences[i];
          if ((remainingSeatsBySpecialty[prefId] ?? 0) > 0) {
            foundSpecId = prefId;
            foundRank = i + 1;
            break;
          }
        }

        if (foundSpecId === null || foundRank === null) {
          noChoiceDoctors.push(doc);
        } else {
          const arr = nextBySpec.get(foundSpecId) || [];
          arr.push({ doctor: doc, choiceRank: foundRank });
          nextBySpec.set(foundSpecId, arr);
        }
      }

      // Remove doctors with no available choices -> waitlist
      if (noChoiceDoctors.length > 0) {
        const noChoiceSet = new Set(noChoiceDoctors.map((d) => d.id));
        for (const doc of noChoiceDoctors) {
          byDoctorId[doc.id] = {
            doctorId: doc.id,
            status: 'waitlist',
            specialtyId: null,
            specialtyName: null,
            matchedChoiceRank: null,
          };
          waitlistDoctorIds.push(doc.id);
        }
        pool = pool.filter((d) => !noChoiceSet.has(d.id));
        if (pool.length === 0) break;
      }

      // Check if any contended specialty has a valid manual tie resolution.
      // If so, resolve one contested specialty first and loop again so losers cascade fairly
      // before non-contended doctors take remaining seats in other specialties.
      let resolvedOneContested = false;
      const toRemoveIds = new Set<string>();

      for (const [specId, contenders] of nextBySpec.entries()) {
        const available = remainingSeatsBySpecialty[specId] ?? 0;
        if (contenders.length > available) {
          const conflictId = `${gpaKey}__${specId}`;
          const resolution = tieResolutions[conflictId];
          if (resolution && resolution.length > 0) {
            const resolutionSet = new Set(resolution);
            const allContendersCovered = contenders.every((c) =>
              resolutionSet.has(c.doctor.id)
            );
            if (allContendersCovered) {
              const orderIndex = new Map<string, number>();
              resolution.forEach((id, idx) => orderIndex.set(id, idx));

              const sortedContenders = [...contenders].sort(
                (a, b) =>
                  (orderIndex.get(a.doctor.id) ?? 999999) -
                  (orderIndex.get(b.doctor.id) ?? 999999)
              );

              const winners = sortedContenders.slice(0, available);
              const specName = specialtyMap.get(specId)?.name ?? specId;

              for (const winner of winners) {
                byDoctorId[winner.doctor.id] = {
                  doctorId: winner.doctor.id,
                  status: 'accepted',
                  specialtyId: specId,
                  specialtyName: specName,
                  matchedChoiceRank: winner.choiceRank,
                };
                bySpecialtyId[specId].push(winner.doctor.id);
                remainingSeatsBySpecialty[specId] -= 1;
                toRemoveIds.add(winner.doctor.id);
              }

              resolvedOneContested = true;
              break; // Cascade losers immediately before seating other specialties in this GPA tier
            }
          }
        }
      }

      if (resolvedOneContested) {
        pool = pool.filter((d) => !toRemoveIds.has(d.id));
        continue;
      }

      // Otherwise, process all specialties in this pass:
      // - Safe specialties (contenders <= available) get seated.
      // - Unresolved contested specialties (contenders > available) halt & hold seats.
      for (const [specId, contenders] of nextBySpec.entries()) {
        const available = remainingSeatsBySpecialty[specId] ?? 0;
        const specName = specialtyMap.get(specId)?.name ?? specId;

        if (contenders.length <= available) {
          for (const item of contenders) {
            byDoctorId[item.doctor.id] = {
              doctorId: item.doctor.id,
              status: 'accepted',
              specialtyId: specId,
              specialtyName: specName,
              matchedChoiceRank: item.choiceRank,
            };
            bySpecialtyId[specId].push(item.doctor.id);
            remainingSeatsBySpecialty[specId] -= 1;
            toRemoveIds.add(item.doctor.id);
          }
        } else {
          const conflictId = `${gpaKey}__${specId}`;
          conflicts.push({
            id: conflictId,
            gpa: contenders[0].doctor.gpa,
            specialtyId: specId,
            specialtyName: specName,
            availableSeats: available,
            tiedDoctorIds: contenders.map((c) => c.doctor.id),
          });

          // Hold contested seats so lower-GPA doctors cannot claim them
          heldSeatsBySpecialty[specId] = (heldSeatsBySpecialty[specId] || 0) + available;
          remainingSeatsBySpecialty[specId] = 0;

          for (const item of contenders) {
            byDoctorId[item.doctor.id] = {
              doctorId: item.doctor.id,
              status: 'tie_pending',
              specialtyId: null,
              specialtyName: null,
              matchedChoiceRank: null,
              tieConflictId: conflictId,
            };
            tiePendingDoctorIds.push(item.doctor.id);
            toRemoveIds.add(item.doctor.id);
          }
        }
      }

      pool = pool.filter((d) => !toRemoveIds.has(d.id));
    }
  }

  let filledSeats = 0;
  for (const specId of Object.keys(bySpecialtyId)) {
    filledSeats += bySpecialtyId[specId].length;
  }

  let heldSeats = 0;
  for (const specId of Object.keys(heldSeatsBySpecialty)) {
    heldSeats += heldSeatsBySpecialty[specId];
  }

  // Sort waitlist and tiePending doctors by GPA descending, then seq ascending
  const docById = new Map(activeDoctors.map((d) => [d.id, d]));
  const sortDescGpa = (aId: string, bId: string) => {
    const a = docById.get(aId);
    const b = docById.get(bId);
    if (!a || !b) return 0;
    if (b.gpa !== a.gpa) return b.gpa - a.gpa;
    return a.seq - b.seq;
  };

  waitlistDoctorIds.sort(sortDescGpa);
  tiePendingDoctorIds.sort(sortDescGpa);

  for (const specId of Object.keys(bySpecialtyId)) {
    bySpecialtyId[specId].sort(sortDescGpa);
  }

  return {
    byDoctorId,
    bySpecialtyId,
    waitlistDoctorIds,
    tiePendingDoctorIds,
    conflicts,
    remainingSeatsBySpecialty,
    heldSeatsBySpecialty,
    totalSeats,
    filledSeats,
    heldSeats,
  };
}
