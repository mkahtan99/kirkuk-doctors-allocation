import { AllocationResult, Doctor, Specialty } from '../types/allocation';
import { getActiveDoctors } from './doctorStatus';

export const CLOSE_COMPETITION_GPA_MARGIN = 1.5;

export type SpecialtyCompetitionLevel = 'high' | 'close' | 'low' | 'unavailable';

export interface SpecialtyCompetitionInfo {
  specialtyId: string;
  totalSeats: number;
  firstChoiceCount: number;
  filledSeats: number;
  heldSeats: number;
  remainingSeats: number;
  cutoffGpa: number | null;
  level: SpecialtyCompetitionLevel;
  label: string;
}

export interface SubmissionReceiptPreferenceItem {
  rank: number;
  specialtyId: string;
  specialtyName: string;
}

export interface SubmissionReceiptData {
  referenceCode: string;
  doctorId: string;
  doctorSeq: number;
  doctorName: string;
  gpa: number;
  dynamicRank: number;
  workplace: string;
  residence: string;
  savedAtIso: string;
  savedAtFormatted: string;
  preferences: SubmissionReceiptPreferenceItem[];
}

/**
 * Immutably moves the preference at `index` directly to rank #1 (index 0).
 */
export const movePreferenceToTop = (preferences: string[], index: number): string[] => {
  if (index <= 0 || index >= preferences.length) {
    return [...preferences];
  }
  const next = [...preferences];
  const [item] = next.splice(index, 1);
  next.unshift(item);
  return next;
};

/**
 * Immutably shifts the preference at `index` by -1 (up) or +1 (down).
 */
export const movePreferenceByOffset = (
  preferences: string[],
  index: number,
  direction: -1 | 1
): string[] => {
  const target = index + direction;
  if (index < 0 || index >= preferences.length || target < 0 || target >= preferences.length) {
    return [...preferences];
  }
  const next = [...preferences];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
};

/**
 * Deterministic short alphanumeric checksum (4 uppercase chars) for official receipt code.
 */
const computeShortHash = (seed: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
};

/**
 * Generates an official unique reference code for a doctor's submission receipt,
 * e.g. `KHD-2026-014-8F2A`.
 */
export const generateReceiptReferenceCode = (
  doctor: Pick<Doctor, 'id' | 'seq'>,
  preferences: string[],
  savedAt: Date
): string => {
  const year = savedAt.getFullYear();
  const seqPart = String(Math.max(0, Math.floor(doctor.seq))).padStart(3, '0');
  const signature = computeShortHash(
    `${doctor.id}|${preferences.join(',')}|${savedAt.getTime()}`
  );
  return `KHD-${year}-${seqPart}-${signature}`;
};

/**
 * Formats a date/time cleanly for Arabic (Iraq) official documents.
 */
export const formatReceiptDateTime = (date: Date): string => {
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString().replace('T', ' ').slice(0, 19);
  }
};

export const formatExactGpa = (gpa: number): string => String(Number(gpa.toFixed(5)));

/**
 * Builds the structured SubmissionReceiptData payload for rendering, printing, and WhatsApp sharing.
 */
export const buildSubmissionReceiptData = (params: {
  doctor: Doctor;
  dynamicRank: number;
  preferences: string[];
  specialties: Specialty[];
  savedAt?: Date;
}): SubmissionReceiptData => {
  const { doctor, dynamicRank, preferences, specialties, savedAt = new Date() } = params;
  const specMap = new Map(specialties.map((s) => [s.id, s]));

  const resolvedPrefs: SubmissionReceiptPreferenceItem[] = preferences.map((specId, idx) => ({
    rank: idx + 1,
    specialtyId: specId,
    specialtyName: specMap.get(specId)?.name ?? specId,
  }));

  return {
    referenceCode: generateReceiptReferenceCode(doctor, preferences, savedAt),
    doctorId: doctor.id,
    doctorSeq: doctor.seq,
    doctorName: doctor.fullName,
    gpa: doctor.gpa,
    dynamicRank,
    workplace: doctor.workplace,
    residence: doctor.residence,
    savedAtIso: savedAt.toISOString(),
    savedAtFormatted: formatReceiptDateTime(savedAt),
    preferences: resolvedPrefs,
  };
};

/**
 * Generates a cleanly structured Arabic message summarizing the official submission receipt for WhatsApp.
 */
export const buildWhatsAppReceiptText = (receipt: SubmissionReceiptData): string => {
  const lines: string[] = [
    'إيصال تأكيد التقديم — نظام توزيع الاختصاصات الطبية (دائرة صحة كركوك)',
    '────────────────────',
    `الرمز المرجعي: ${receipt.referenceCode}`,
    `اسم الطبيب: ${receipt.doctorName}`,
    `المعدل التراكمي: ${formatExactGpa(receipt.gpa)}`,
    `التسلسل العام: #${receipt.dynamicRank}`,
    `تاريخ ووقت الحفظ: ${receipt.savedAtFormatted}`,
    '────────────────────',
    `قائمة الرغبات المعتمدة (${receipt.preferences.length}):`,
    ...receipt.preferences.map((item) => `${item.rank}. ${item.specialtyName}`),
    '────────────────────',
    'نسخة إلكترونية للاحتفاظ الشخصي.',
  ];
  return lines.join('\n');
};

/**
 * Builds a standards-compliant `https://wa.me/?text=...` share URL without using window.open.
 */
export const buildWhatsAppShareUrl = (receipt: SubmissionReceiptData): string => {
  const text = buildWhatsAppReceiptText(receipt);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};

/**
 * Computes real-time demand (first-choice applicants count) and estimated competition level
 * for each specialty relative to the currently logged-in doctor's GPA and the live allocation.
 */
export const computeSpecialtyCompetitionStats = (
  specialties: Specialty[],
  doctors: Doctor[],
  allocation: AllocationResult,
  currentDoctor: Doctor | null
): Record<string, SpecialtyCompetitionInfo> => {
  const activeDoctors = getActiveDoctors(doctors);
  const doctorById = new Map(activeDoctors.map((d) => [d.id, d]));

  // Count first-choice applicants strictly among active doctors
  const firstChoiceCounts = new Map<string, number>();
  for (const doc of activeDoctors) {
    const firstPref = doc.preferences?.[0];
    if (firstPref) {
      firstChoiceCounts.set(firstPref, (firstChoiceCounts.get(firstPref) ?? 0) + 1);
    }
  }

  // Index lowest tie-conflict GPA per specialty if seats are held by a tie
  const tieCutoffBySpecId = new Map<string, number>();
  for (const conflict of allocation.conflicts) {
    const existing = tieCutoffBySpecId.get(conflict.specialtyId);
    if (existing === undefined || conflict.gpa < existing) {
      tieCutoffBySpecId.set(conflict.specialtyId, conflict.gpa);
    }
  }

  const currentDoctorAlloc = currentDoctor ? allocation.byDoctorId[currentDoctor.id] : undefined;
  const result: Record<string, SpecialtyCompetitionInfo> = {};

  for (const spec of specialties) {
    const acceptedIds = allocation.bySpecialtyId[spec.id] ?? [];
    const filledSeats = acceptedIds.length;
    const heldSeats = allocation.heldSeatsBySpecialty[spec.id] ?? 0;
    const remainingSeats =
      allocation.remainingSeatsBySpecialty[spec.id] ??
      Math.max(0, spec.seats - filledSeats - heldSeats);
    const firstChoiceCount = firstChoiceCounts.get(spec.id) ?? 0;

    // Determine lowest GPA currently holding a seat in this specialty
    let cutoffGpa: number | null = null;
    for (const docId of acceptedIds) {
      const doc = doctorById.get(docId);
      if (!doc) continue;
      if (cutoffGpa === null || doc.gpa < cutoffGpa) {
        cutoffGpa = doc.gpa;
      }
    }
    const tieGpa = tieCutoffBySpecId.get(spec.id);
    if (tieGpa !== undefined && (cutoffGpa === null || tieGpa < cutoffGpa)) {
      cutoffGpa = tieGpa;
    }

    let level: SpecialtyCompetitionLevel;
    let label: string;

    if (spec.seats <= 0) {
      level = 'unavailable';
      label = 'غير متاح (0 مقعد)';
    } else if (
      currentDoctor &&
      currentDoctorAlloc?.status === 'accepted' &&
      currentDoctorAlloc.specialtyId === spec.id
    ) {
      level = 'high';
      label = 'مقبول حالياً';
    } else if (remainingSeats > 0) {
      level = 'high';
      label = 'مقاعد شاغرة متاحة';
    } else if (!currentDoctor || cutoffGpa === null) {
      level = 'close';
      label = 'منافسة متقاربة';
    } else {
      const EPSILON = 0.00001;
      if (currentDoctor.gpa > cutoffGpa + EPSILON) {
        level = 'high';
        label = 'معدلك أعلى من الحد الحالي';
      } else if (cutoffGpa - currentDoctor.gpa <= CLOSE_COMPETITION_GPA_MARGIN + EPSILON) {
        level = 'close';
        label = 'منافسة متقاربة';
      } else {
        level = 'low';
        label = 'المقبولون أعلى معدلاً';
      }
    }

    result[spec.id] = {
      specialtyId: spec.id,
      totalSeats: spec.seats,
      firstChoiceCount,
      filledSeats,
      heldSeats,
      remainingSeats,
      cutoffGpa,
      level,
      label,
    };
  }

  return result;
};
