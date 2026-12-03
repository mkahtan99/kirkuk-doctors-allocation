import { Doctor } from '../types/allocation';
import { generateUniquePassword } from './importExport';

export function normalizeDoctorNameForSync(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

function nextAvailableDoctorSlot(
  startingNum: number,
  usedIds: Set<string>,
  usedUsernames: Set<string>
): { id: string; username: string } {
  let num = Math.max(1, startingNum);
  while (true) {
    const padded = String(num).padStart(3, '0');
    const candidateId = `doc_${padded}`;
    const candidateUsername = `doc${padded}`;
    if (!usedIds.has(candidateId) && !usedUsernames.has(candidateUsername)) {
      return { id: candidateId, username: candidateUsername };
    }
    num++;
  }
}

function createNonCollidingPassword(
  seedIndex: number,
  usedPasswords: Set<string>,
  generatePwd: (seed: number) => string
): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = generatePwd(seedIndex + attempt * 17);
    if (candidate && !usedPasswords.has(candidate)) {
      return candidate;
    }
  }
  const fallback = `${generatePwd(seedIndex + 99)}X`;
  return fallback;
}

/**
 * Compares live/stored doctors against seed doctors by normalized Arabic `fullName`.
 * Returns ONLY doctors genuinely missing from `existingDoctors`, assigning
 * non-colliding IDs/usernames/seqs and fresh unique passwords so existing doctors
 * (and their preferences/passwords) are never overwritten or deleted.
 */
export function findMissingSeedDoctors(
  existingDoctors: Doctor[],
  seedDoctors: Doctor[],
  generatePwd: (seed: number) => string = generateUniquePassword
): Doctor[] {
  const existingNames = new Set(
    existingDoctors.map((d) => normalizeDoctorNameForSync(d.fullName))
  );
  const usedIds = new Set(existingDoctors.map((d) => d.id));
  const usedUsernames = new Set(existingDoctors.map((d) => d.username));
  const usedPasswords = new Set(existingDoctors.map((d) => d.password));
  const usedSeqs = new Set(existingDoctors.map((d) => d.seq));
  let maxSeq = existingDoctors.reduce((max, d) => (d.seq > max ? d.seq : max), 0);

  const missing: Doctor[] = [];

  seedDoctors.forEach((seedDoc, idx) => {
    const normName = normalizeDoctorNameForSync(seedDoc.fullName);
    if (existingNames.has(normName)) {
      return;
    }

    const canUseSeedSlot =
      !usedIds.has(seedDoc.id) && !usedUsernames.has(seedDoc.username);
    const slot = canUseSeedSlot
      ? { id: seedDoc.id, username: seedDoc.username }
      : nextAvailableDoctorSlot(
          existingDoctors.length + missing.length + 1,
          usedIds,
          usedUsernames
        );

    let assignedSeq = seedDoc.seq;
    if (usedSeqs.has(assignedSeq)) {
      maxSeq += 1;
      assignedSeq = maxSeq;
    } else if (assignedSeq > maxSeq) {
      maxSeq = assignedSeq;
    }

    const assignedPassword = createNonCollidingPassword(
      assignedSeq + idx + 13,
      usedPasswords,
      generatePwd
    );

    usedIds.add(slot.id);
    usedUsernames.add(slot.username);
    usedPasswords.add(assignedPassword);
    usedSeqs.add(assignedSeq);
    existingNames.add(normName);

    missing.push({
      ...seedDoc,
      id: slot.id,
      username: slot.username,
      seq: assignedSeq,
      password: assignedPassword,
      preferences: [...seedDoc.preferences],
    });
  });

  return missing;
}

/**
 * Merges any missing seed doctors into an existing doctor array without modifying
 * or reordering existing entries (except appending the missing ones).
 */
export function mergeMissingSeedDoctors(
  existingDoctors: Doctor[],
  seedDoctors: Doctor[],
  generatePwd: (seed: number) => string = generateUniquePassword
): { doctors: Doctor[]; added: Doctor[] } {
  const added = findMissingSeedDoctors(existingDoctors, seedDoctors, generatePwd);
  if (added.length === 0) {
    return { doctors: existingDoctors, added: [] };
  }
  return {
    doctors: [...existingDoctors, ...added],
    added,
  };
}
