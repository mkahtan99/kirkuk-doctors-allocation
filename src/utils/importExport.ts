import * as XLSX from 'xlsx';
import {
  AllocationResult,
  Doctor,
  DoctorGender,
  Specialty,
  SystemState,
} from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';
import { getActiveDoctors } from './doctorStatus';

const PASS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUniquePassword(indexSeed: number): string {
  const randBytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < 6; i++) {
      randBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += PASS_ALPHABET[(randBytes[i] + indexSeed * (i + 3)) % PASS_ALPHABET.length];
  }
  return `KRK-${code}`;
}

function normalizeGender(val: unknown): DoctorGender {
  const s = String(val ?? '').trim().toLowerCase();
  if (
    s.includes('انثى') ||
    s.includes('أنثى') ||
    s === 'f' ||
    s === 'female' ||
    s.includes('مؤنث')
  ) {
    return 'أنثى';
  }
  return 'ذكر';
}

function resolvePreferenceIds(rawPrefs: unknown, specialties: Specialty[]): string[] {
  if (!rawPrefs) return [];
  const list = Array.isArray(rawPrefs)
    ? rawPrefs
    : String(rawPrefs)
        .split(/[,،;|/]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const byId = new Map(specialties.map((s) => [s.id.toLowerCase(), s.id]));
  const byName = new Map(specialties.map((s) => [s.name.trim(), s.id]));
  const byOrder = new Map(specialties.map((s) => [String(s.order), s.id]));

  const result: string[] = [];
  for (const item of list) {
    const key = String(item).trim();
    const matched =
      byId.get(key.toLowerCase()) ||
      byName.get(key) ||
      byOrder.get(key) ||
      specialties.find((s) => s.name.includes(key) && key.length >= 3)?.id;

    if (matched && !result.includes(matched)) {
      result.push(matched);
    }
  }
  return result;
}

function pickField(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return row[k];
    }
  }
  // Case-insensitive fallback
  const lowerMap = new Map(
    Object.keys(row).map((key) => [key.trim().toLowerCase(), row[key]])
  );
  for (const k of keys) {
    const found = lowerMap.get(k.toLowerCase());
    if (found !== undefined && found !== null && String(found).trim() !== '') {
      return found;
    }
  }
  return undefined;
}

export function parseDoctorsFromJsonInput(
  raw: unknown,
  specialties: Specialty[]
): Doctor[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && raw !== null && Array.isArray((raw as { doctors?: unknown }).doctors)
      ? (raw as { doctors: unknown[] }).doctors
      : null;

  if (!arr || arr.length === 0) {
    throw new Error('لم يتم العثور على مصفوفة أطباء صالحة في البيانات المدخلة.');
  }

  const usedUsernames = new Set<string>();
  const doctors: Doctor[] = [];

  arr.forEach((item, idx) => {
    if (typeof item !== 'object' || item === null) return;
    const row = item as Record<string, unknown>;

    const rawSeq = pickField(row, ['seq', 'rank', 'sequence', 'no', 'التسلسل', 'ت', 'رقم']);
    const seq = rawSeq !== undefined && !Number.isNaN(Number(rawSeq)) ? Number(rawSeq) : idx + 1;

    const fullNameRaw = pickField(row, [
      'fullName',
      'full_name',
      'name',
      'الاسم الكامل',
      'الاسم الثلاثي',
      'الاسم',
      'اسم الطبيب',
    ]);
    const fullName = fullNameRaw ? String(fullNameRaw).trim() : `طبيب ${seq}`;

    const rawGpa = pickField(row, [
      'gpa',
      'average',
      'score',
      'grade',
      'المعدل التراكمي',
      'المعدل',
    ]);
    const gpaNum = Number(String(rawGpa ?? '0').replace(/[^\d.]/g, ''));
    const gpa = Number.isFinite(gpaNum) ? Math.round(gpaNum * 1000000) / 1000000 : 0;

    const gender = normalizeGender(
      pickField(row, ['gender', 'sex', 'الجنس'])
    );
    const residence = String(
      pickField(row, ['residence', 'address', 'city', 'السكن', 'العنوان']) ?? 'كركوك'
    ).trim();
    const workplace = String(
      pickField(row, ['workplace', 'hospital', 'facility', 'محل الاشتغال', 'مكان العمل', 'المستشفى']) ??
        'دائرة صحة كركوك'
    ).trim();
    const notes = String(
      pickField(row, ['notes', 'note', 'remarks', 'الملاحظات', 'ملاحظات']) ?? ''
    ).trim();

    let username = String(
      pickField(row, ['username', 'user', 'اسم المستخدم']) ??
        `doc${String(seq).padStart(3, '0')}`
    ).trim();
    while (usedUsernames.has(username)) {
      username = `${username}_${idx + 1}`;
    }
    usedUsernames.add(username);

    const password = String(
      pickField(row, ['password', 'pass', 'كلمة المرور']) ?? generateUniquePassword(seq + idx)
    ).trim();

    const rawPrefs = pickField(row, [
      'preferences',
      'choices',
      'wishes',
      'الرغبات',
      'الاختيارات',
    ]);
    const preferences = resolvePreferenceIds(rawPrefs, specialties);

    const rawId = pickField(row, ['id']);
    const id = rawId ? String(rawId).trim() : `doc_${String(seq).padStart(3, '0')}_${idx + 1}`;

    const rawIsActive = row.isActive;
    const isActive = rawIsActive === false ? false : true;

    doctors.push({
      id,
      seq,
      fullName,
      gpa,
      gender,
      residence,
      workplace,
      notes,
      username,
      password,
      preferences,
      isActive,
      ...(typeof row.deactivatedAt === 'string'
        ? { deactivatedAt: row.deactivatedAt }
        : {}),
      ...(typeof row.deactivatedReason === 'string' && row.deactivatedReason.trim()
        ? { deactivatedReason: row.deactivatedReason.trim() }
        : {}),
    });
  });

  if (doctors.length === 0) {
    throw new Error('المصفوفة لا تحتوي على سجلات أطباء صالحة.');
  }

  return doctors;
}

export async function parseDoctorsFromExcelFile(
  file: File,
  specialties: Specialty[]
): Promise<Doctor[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('ملف الإكسل فارغ ولا يحتوي على أي ورقة عمل.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  return parseDoctorsFromJsonInput(rows, specialties);
}

export function buildCredentialsExcelRows(doctors: Doctor[]) {
  const sorted = sortDoctorsByGpaDesc(getActiveDoctors(doctors));
  return sorted.map((d, idx) => ({
    التسلسل: idx + 1,
    'الاسم الكامل': d.fullName,
    'المعدل التراكمي': d.gpa,
    الجنس: d.gender,
    السكن: d.residence,
    'محل الاشتغال': d.workplace,
    'اسم المستخدم': d.username,
    'كلمة المرور': d.password,
    الملاحظات: d.notes,
  }));
}

export function exportCredentialsExcel(doctors: Doctor[]): void {
  const rows = buildCredentialsExcelRows(doctors);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 15 },
    { wch: 10 },
    { wch: 22 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'حسابات الأطباء');
  XLSX.writeFile(wb, `حسابات_الأطباء_كركوك_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function buildResultsExcelSheets(
  specialties: Specialty[],
  doctors: Doctor[],
  allocation: AllocationResult
) {
  const activeDoctors = getActiveDoctors(doctors);
  const docMap = new Map(activeDoctors.map((d) => [d.id, d]));
  const rankMap = buildDynamicRankMap(activeDoctors);

  const summaryRows = specialties.map((s) => {
    const acceptedIds = (allocation.bySpecialtyId[s.id] || []).filter((id) =>
      docMap.has(id)
    );
    const remaining = allocation.remainingSeatsBySpecialty[s.id] ?? 0;
    const held = allocation.heldSeatsBySpecialty[s.id] ?? 0;
    return {
      ت: s.order,
      الاختصاص: s.name,
      'المقاعد المخصصة': s.seats,
      'المقاعد المشغولة': acceptedIds.length,
      'محتجز للتعادل': held,
      الشاغر: remaining,
      الوسوم: s.tags.join('، '),
      'أسماء المقبولين': acceptedIds
        .map((id) => {
          const doc = docMap.get(id);
          return doc ? `${doc.fullName} (${Number(doc.gpa.toFixed(5))})` : id;
        })
        .join(' | '),
    };
  });

  const sortedDoctors = sortDoctorsByGpaDesc(activeDoctors);
  const detailedRows = sortedDoctors.map((d, idx) => {
    const alloc = allocation.byDoctorId[d.id];
    const dynamicRank = rankMap.get(d.id) ?? idx + 1;
    const statusLabel =
      alloc?.status === 'accepted'
        ? 'مقبول'
        : alloc?.status === 'tie_pending'
          ? 'معلق لكسر التعادل'
          : 'احتياط / غير مقبول';
    return {
      'الترتيب بالمعدل': idx + 1,
      التسلسل: dynamicRank,
      'الاسم الكامل': d.fullName,
      'المعدل التراكمي': d.gpa,
      الجنس: d.gender,
      السكن: d.residence,
      'محل الاشتغال': d.workplace,
      الحالة: statusLabel,
      'الاختصاص المقبول': alloc?.specialtyName ?? '—',
      'تسلسل الرغبة': alloc?.matchedChoiceRank ?? '—',
    };
  });

  const waitlistDoctors = sortDoctorsByGpaDesc(
    allocation.waitlistDoctorIds
      .map((id) => docMap.get(id))
      .filter((d): d is Doctor => Boolean(d))
  );

  const waitlistRows = waitlistDoctors.map((d, idx) => ({
    التسلسل: rankMap.get(d.id) ?? idx + 1,
    'الاسم الكامل': d.fullName,
    'المعدل التراكمي': d.gpa,
    الجنس: d.gender,
    السكن: d.residence,
    'محل الاشتغال': d.workplace,
    'عدد الرغبات المسجلة': d.preferences.length,
  }));

  return { summaryRows, detailedRows, waitlistRows };
}

export function exportResultsExcel(
  specialties: Specialty[],
  doctors: Doctor[],
  allocation: AllocationResult
): void {
  const { summaryRows, detailedRows, waitlistRows } = buildResultsExcelSheets(
    specialties,
    doctors,
    allocation
  );

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  const wsDetailed = XLSX.utils.json_to_sheet(detailedRows);
  const wsWaitlist = XLSX.utils.json_to_sheet(waitlistRows);

  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص الاختصاصات');
  XLSX.utils.book_append_sheet(wb, wsDetailed, 'النتائج التفصيلية');
  XLSX.utils.book_append_sheet(wb, wsWaitlist, 'قائمة الاحتياط');

  XLSX.writeFile(wb, `نتائج_التوزيع_كركوك_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportFullStateJson(state: SystemState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `kirkuk-allocation-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function parseFullStateJson(rawText: string): SystemState {
  const parsed = JSON.parse(rawText) as Partial<SystemState>;
  if (!parsed || !Array.isArray(parsed.specialties) || !Array.isArray(parsed.doctors)) {
    throw new Error('ملف JSON لا يطابق بنية النظام الكاملة (specialties و doctors مطلوبان).');
  }
  return {
    specialties: parsed.specialties,
    doctors: parsed.doctors,
    tieResolutions: parsed.tieResolutions || {},
    settings: parsed.settings || {
      submissionOpen: true,
      isFinalized: false,
      showTagsPublicly: true,
      adminPassword: 'admin',
      finalizedAt: null,
    },
    adminUsers: Array.isArray(parsed.adminUsers) ? parsed.adminUsers : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
  };
}
