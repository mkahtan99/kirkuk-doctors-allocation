import { Specialty, SpecialtyTag } from '../types/allocation';
import { normalizeSpecialtyName } from './specialtyManagement';

export interface ApprovedSeatPlanEntry {
  name: string;
  seats: number;
  tags: SpecialtyTag[];
  aliases: string[];
}

/**
 * Official 27-specialty approved plan totaling 142 seats.
 */
export const APPROVED_SEAT_PLAN: ApprovedSeatPlanEntry[] = [
  { name: 'الجراحة التجميلية', seats: 5, tags: ['MINOR'], aliases: [] },
  { name: 'الإيكو', seats: 5, tags: ['MINOR'], aliases: ['ايكو'] },
  { name: 'الكسور', seats: 9, tags: ['MAJOR'], aliases: [] },
  {
    name: 'أمراض دم أطفال',
    seats: 1,
    tags: ['MINOR', 'شحيح'],
    aliases: ['امراض الدم اطفال', 'دم اطفال'],
  },
  {
    name: 'أمراض دم بالغين',
    seats: 3,
    tags: ['MINOR'],
    aliases: ['امراض الدم بالغين', 'دم بالغين'],
  },
  { name: 'البولية', seats: 9, tags: ['MINOR'], aliases: [] },
  {
    name: 'طب الجملة العصبية',
    seats: 2,
    tags: ['MINOR'],
    aliases: ['الجملة العصبية'],
  },
  {
    name: 'الكلية للبالغين (أمراض الكلى)',
    seats: 2,
    tags: ['MINOR', 'شحيح'],
    aliases: ['الكلية للبالغين', 'أمراض الكلى', 'امراض الكلى للبالغين'],
  },
  { name: 'المفاصل', seats: 6, tags: ['MINOR'], aliases: [] },
  {
    name: 'التنفسية',
    seats: 2,
    tags: ['MINOR', 'شحيح'],
    aliases: ['الصدرية والتنفسية', 'الأمراض الصدرية والتنفسية', 'الصدرية'],
  },
  { name: 'فسلجة الأعصاب', seats: 2, tags: ['MINOR'], aliases: [] },
  { name: 'النسيج المرضي', seats: 5, tags: ['MINOR', 'شحيح'], aliases: [] },
  { name: 'الأشعة التشخيصية', seats: 10, tags: ['MINOR'], aliases: [] },
  { name: 'العيون', seats: 2, tags: ['MINOR'], aliases: [] },
  { name: 'الجلدية', seats: 1, tags: ['MINOR'], aliases: [] },
  {
    name: 'الأنف والأذن والحنجرة (ENT)',
    seats: 2,
    tags: ['MINOR'],
    aliases: ['الأنف والأذن والحنجرة', 'انف واذن وحنجرة', 'ENT'],
  },
  { name: 'الباطنية', seats: 10, tags: ['MAJOR'], aliases: [] },
  { name: 'الجراحة العامة', seats: 10, tags: ['MAJOR'], aliases: [] },
  { name: 'الأطفال', seats: 18, tags: ['MAJOR'], aliases: [] },
  { name: 'النسائية والتوليد', seats: 18, tags: ['MAJOR', 'حافز'], aliases: [] },
  { name: 'التخدير', seats: 3, tags: ['MAJOR', 'شحيح', 'حافز'], aliases: [] },
  {
    name: 'جراحة الصدر',
    seats: 2,
    tags: ['MINOR', 'شحيح'],
    aliases: [
      'جراحة القلب والصدر والأوعية الدموية',
      'جراحة الصدر والأوعية الدموية',
    ],
  },
  { name: 'الطب النفسي', seats: 1, tags: ['MINOR', 'شحيح'], aliases: [] },
  { name: 'الأورام', seats: 3, tags: ['MINOR', 'شحيح'], aliases: [] },
  { name: 'جراحة الأطفال', seats: 2, tags: ['MINOR', 'شحيح'], aliases: [] },
  { name: 'جراحة الجملة العصبية', seats: 4, tags: ['MINOR', 'شحيح'], aliases: [] },
  {
    name: 'طب الطوارئ',
    seats: 5,
    tags: ['MAJOR', 'شحيح', 'حافز'],
    aliases: ['الطوارئ'],
  },
];

export interface ApprovedSeatPlanResult {
  toUpdate: Array<{ id: string; name: string; seats: number; previousSeats: number }>;
  toAdd: Specialty[];
  toZero: Array<{ id: string; name: string; previousSeats: number }>;
  nextSpecialties: Specialty[];
  totalSeats: number;
}

export function matchApprovedPlanEntry(
  existingSpecName: string
): ApprovedSeatPlanEntry | undefined {
  const norm = normalizeSpecialtyName(existingSpecName);
  if (!norm) return undefined;
  return APPROVED_SEAT_PLAN.find((entry) => {
    const candidates = [entry.name, ...entry.aliases].map(normalizeSpecialtyName);
    return candidates.includes(norm);
  });
}

export function planApprovedSeatUpdate(
  existingSpecialties: readonly Specialty[],
  idPrefix = `spec_plan_${Date.now()}`
): ApprovedSeatPlanResult {
  const sortedExisting = [...existingSpecialties].sort((a, b) => a.order - b.order);
  const matchedPlanIndexes = new Set<number>();
  const matchedExistingIds = new Set<string>();

  const toUpdate: ApprovedSeatPlanResult['toUpdate'] = [];
  const toZero: ApprovedSeatPlanResult['toZero'] = [];
  const toAdd: Specialty[] = [];

  const updatedMap = new Map<string, Specialty>();

  // 1. Match each existing specialty to at most one approved plan entry (avoid duplicates)
  for (const spec of sortedExisting) {
    const norm = normalizeSpecialtyName(spec.name);
    const planIdx = APPROVED_SEAT_PLAN.findIndex((entry, idx) => {
      if (matchedPlanIndexes.has(idx)) return false;
      const candidates = [entry.name, ...entry.aliases].map(normalizeSpecialtyName);
      return candidates.includes(norm);
    });

    if (planIdx !== -1) {
      const planEntry = APPROVED_SEAT_PLAN[planIdx];
      matchedPlanIndexes.add(planIdx);
      matchedExistingIds.add(spec.id);
      toUpdate.push({
        id: spec.id,
        name: spec.name,
        seats: planEntry.seats,
        previousSeats: spec.seats,
      });
      updatedMap.set(spec.id, {
        ...spec,
        seats: planEntry.seats,
      });
    } else {
      toZero.push({
        id: spec.id,
        name: spec.name,
        previousSeats: spec.seats,
      });
      updatedMap.set(spec.id, {
        ...spec,
        seats: 0,
      });
    }
  }

  // 2. Add any approved plan entries not found in existingSpecialties
  let nextOrder =
    sortedExisting.reduce((max, s) => (s.order > max ? s.order : max), 0) + 1;

  APPROVED_SEAT_PLAN.forEach((entry, idx) => {
    if (matchedPlanIndexes.has(idx)) return;
    const newSpec: Specialty = {
      id: `${idPrefix}_${idx + 1}`,
      order: nextOrder++,
      name: entry.name,
      seats: entry.seats,
      tags: [...entry.tags],
    };
    toAdd.push(newSpec);
  });

  const nextSpecialties = [
    ...sortedExisting.map((s) => updatedMap.get(s.id) ?? s),
    ...toAdd,
  ].sort((a, b) => a.order - b.order);

  const totalSeats = nextSpecialties.reduce((sum, s) => sum + s.seats, 0);

  return {
    toUpdate,
    toAdd,
    toZero,
    nextSpecialties,
    totalSeats,
  };
}
