import { AllocationResult, Doctor, Specialty } from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';
import { getActiveDoctors } from './doctorStatus';

export type OfficialReportSortMode = 'by_gpa' | 'by_specialty';

export interface OfficialReportRow {
  rank: number;
  doctorId: string;
  fullName: string;
  gpa: number;
  gpaFormatted: string;
  workplace: string;
  residence: string;
  status: 'accepted' | 'tie_pending' | 'waitlist' | 'not_submitted';
  specialtyId: string | null;
  specialtyName: string;
  matchedChoiceRank: number | null;
  choiceRankLabel: string;
}

export interface OfficialSpecialtyGroup {
  specialty: Specialty;
  seats: number;
  filledCount: number;
  heldCount: number;
  remainingCount: number;
  rows: Array<OfficialReportRow & { specialtyIndex: number }>;
}

export interface OfficialReportSummary {
  activeDoctorsCount: number;
  completedDoctorsCount: number;
  pendingDoctorsCount: number;
  totalSeats: number;
  filledSeats: number;
  vacantSeats: number;
  conflictsCount: number;
}

export function formatExactGpa(gpa: number): string {
  if (!Number.isFinite(gpa)) return '0';
  return String(Number(gpa.toFixed(5)));
}

export function buildOfficialReportSummary(
  doctors: Doctor[],
  allocation: AllocationResult
): OfficialReportSummary {
  const activeDoctors = getActiveDoctors(doctors);
  const completedDoctorsCount = activeDoctors.filter(
    (d) => Array.isArray(d.preferences) && d.preferences.length > 0
  ).length;
  const pendingDoctorsCount = Math.max(
    0,
    activeDoctors.length - completedDoctorsCount
  );
  const vacantSeats = Math.max(
    0,
    allocation.totalSeats - allocation.filledSeats - allocation.heldSeats
  );

  return {
    activeDoctorsCount: activeDoctors.length,
    completedDoctorsCount,
    pendingDoctorsCount,
    totalSeats: allocation.totalSeats,
    filledSeats: allocation.filledSeats,
    vacantSeats,
    conflictsCount: allocation.conflicts.length,
  };
}

/**
 * Builds the official GPA-sorted rows for ALL active doctors only.
 * Deactivated doctors (`isActive === false`) are strictly excluded.
 */
export function buildOfficialGpaReportRows(
  doctors: Doctor[],
  allocation: AllocationResult
): OfficialReportRow[] {
  const activeDoctors = sortDoctorsByGpaDesc(getActiveDoctors(doctors));
  const rankMap = buildDynamicRankMap(activeDoctors);

  return activeDoctors.map((doc, idx) => {
    const alloc = allocation.byDoctorId[doc.id];
    const hasPrefs = Array.isArray(doc.preferences) && doc.preferences.length > 0;
    const rank = rankMap.get(doc.id) ?? idx + 1;

    let status: OfficialReportRow['status'];
    let specialtyName: string;
    let specialtyId: string | null = null;
    let matchedChoiceRank: number | null = null;
    let choiceRankLabel = '—';

    if (alloc?.status === 'accepted' && alloc.specialtyName) {
      status = 'accepted';
      specialtyId = alloc.specialtyId;
      specialtyName = alloc.specialtyName;
      matchedChoiceRank = alloc.matchedChoiceRank;
      choiceRankLabel =
        alloc.matchedChoiceRank !== null ? `الرغبة #${alloc.matchedChoiceRank}` : '—';
    } else if (alloc?.status === 'tie_pending') {
      status = 'tie_pending';
      specialtyName = 'تعادل معلق (بانتظار الحسم)';
    } else if (!hasPrefs) {
      status = 'not_submitted';
      specialtyName = 'لم يكمل التقديم';
    } else {
      status = 'waitlist';
      specialtyName = 'احتياط / غير مرشح';
    }

    return {
      rank,
      doctorId: doc.id,
      fullName: doc.fullName,
      gpa: doc.gpa,
      gpaFormatted: formatExactGpa(doc.gpa),
      workplace: doc.workplace,
      residence: doc.residence,
      status,
      specialtyId,
      specialtyName,
      matchedChoiceRank,
      choiceRankLabel,
    };
  });
}

/**
 * Builds the official specialty-grouped structure for active doctors only,
 * preserving the 32 specialties in official order plus unallocated active doctors.
 */
export function buildOfficialSpecialtyGroups(
  specialties: Specialty[],
  doctors: Doctor[],
  allocation: AllocationResult
): {
  groups: OfficialSpecialtyGroup[];
  unallocatedRows: OfficialReportRow[];
} {
  const allRows = buildOfficialGpaReportRows(doctors, allocation);
  const rowByDoctorId = new Map(allRows.map((row) => [row.doctorId, row]));

  const sortedSpecialties = [...specialties].sort((a, b) => a.order - b.order);
  const allocatedIds = new Set<string>();

  const groups: OfficialSpecialtyGroup[] = sortedSpecialties.map((spec) => {
    const acceptedIds = allocation.bySpecialtyId[spec.id] ?? [];
    const rows: Array<OfficialReportRow & { specialtyIndex: number }> = [];

    for (const docId of acceptedIds) {
      const baseRow = rowByDoctorId.get(docId);
      if (!baseRow) continue;
      allocatedIds.add(docId);
      rows.push({
        ...baseRow,
        specialtyIndex: rows.length + 1,
      });
    }

    const heldCount = allocation.heldSeatsBySpecialty[spec.id] ?? 0;
    const remainingCount =
      allocation.remainingSeatsBySpecialty[spec.id] ??
      Math.max(0, spec.seats - rows.length - heldCount);

    return {
      specialty: spec,
      seats: spec.seats,
      filledCount: rows.length,
      heldCount,
      remainingCount,
      rows,
    };
  });

  const unallocatedRows = allRows.filter((row) => !allocatedIds.has(row.doctorId));

  return {
    groups,
    unallocatedRows,
  };
}

export function formatOfficialPrintTimestamp(date: Date = new Date()): string {
  try {
    return date.toLocaleString('ar-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString();
  }
}

export const OFFICIAL_PRINT_SIGNATURES = [
  { role: 'عضو اللجنة', lineLabel: 'الاسم والتوقيع' },
  { role: 'عضو اللجنة', lineLabel: 'الاسم والتوقيع' },
  { role: 'مسؤول شعبة التدريب والتطوير', lineLabel: 'الاسم والتوقيع' },
  { role: 'مصادقة مدير عام دائرة صحة كركوك', lineLabel: 'التوقيع والختم الرسمي' },
] as const;
