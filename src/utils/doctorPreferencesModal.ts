import {
  AllocationResult,
  Doctor,
  DoctorAllocation,
  Specialty,
} from '../types/allocation';
import { isDoctorActive } from './doctorStatus';

export interface DoctorPreferenceRow {
  rank: number;
  specialtyId: string;
  specialtyName: string;
  seats: number;
  isMatched: boolean;
}

/**
 * Maps a doctor's ordered preference IDs into rich display rows,
 * marking the exact specialty/rank where the doctor is currently accepted.
 */
export function buildDoctorPreferenceRows(
  doctor: Doctor,
  specialties: Specialty[],
  allocation: AllocationResult
): DoctorPreferenceRow[] {
  const specMap = new Map(specialties.map((s) => [s.id, s]));
  const docAlloc: DoctorAllocation | undefined = allocation.byDoctorId[doctor.id];
  const isAccepted = isDoctorActive(doctor) && docAlloc?.status === 'accepted';

  return (doctor.preferences ?? []).map((specId, idx) => {
    const spec = specMap.get(specId);
    const rank = idx + 1;
    const isMatched =
      Boolean(isAccepted) &&
      docAlloc?.specialtyId === specId &&
      (docAlloc?.matchedChoiceRank === null || docAlloc?.matchedChoiceRank === rank);

    return {
      rank,
      specialtyId: specId,
      specialtyName: spec?.name ?? specId,
      seats: spec?.seats ?? 0,
      isMatched,
    };
  });
}

/**
 * Formats a clean, plain-text summary of a doctor's ranked preferences
 * ready for one-click copying by committee admins.
 */
export function formatDoctorPreferencesClipboardText(
  doctor: Doctor,
  dynamicRank: number | undefined,
  rows: DoctorPreferenceRow[],
  allocation: AllocationResult
): string {
  const active = isDoctorActive(doctor);
  const alloc = allocation.byDoctorId[doctor.id];
  const lines: string[] = [
    `الطبيب: ${doctor.fullName}`,
    `المعدل التراكمي: ${Number(doctor.gpa.toFixed(5))}`,
    `التسلسل العام: ${active && dynamicRank !== undefined ? `#${dynamicRank}` : 'مستبعد (حساب مُلغى تفعيله)'}`,
  ];

  if (!active) {
    lines.push('النتيجة الحالية: مستبعد من التوزيع (حساب مُلغى تفعيله)');
  } else if (alloc?.status === 'accepted') {
    lines.push(
      `النتيجة الحالية: مقبول في ${alloc.specialtyName} (الرغبة #${alloc.matchedChoiceRank ?? '—'})`
    );
  } else if (alloc?.status === 'tie_pending') {
    lines.push('النتيجة الحالية: معلق لكسر التعادل اليدوي');
  } else if (rows.length === 0) {
    lines.push('النتيجة الحالية: لم يقدّم رغباته بعد');
  } else {
    lines.push('النتيجة الحالية: احتياط / لم يُرشّح حالياً');
  }

  if (rows.length === 0) {
    lines.push('قائمة الرغبات: لا توجد رغبات مسجلة.');
  } else {
    lines.push(`قائمة الرغبات (${rows.length}):`);
    for (const row of rows) {
      lines.push(
        `${row.rank}. ${row.specialtyName}${row.isMatched ? ' [مقبول في هذه الرغبة]' : ''}`
      );
    }
  }

  return lines.join('\n');
}
