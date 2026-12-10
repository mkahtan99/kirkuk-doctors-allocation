import { Specialty } from '../types/allocation';

export interface SpecialtyDraftInput {
  name: string;
  seats: number | string;
}

export type SpecialtyValidationResult =
  | {
      valid: true;
      name: string;
      seats: number;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Normalizes a specialty name for strict duplicate comparison:
 * trims, collapses spaces, removes Arabic diacritics/tatweel,
 * normalizes Alef/Teh-Marbuta/Alef-Maksura, strips leading "الـ",
 * and strips parenthetical punctuation.
 */
export function normalizeSpecialtyName(name: string): string {
  return name
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[()\[\].,،\-_/\\]+/g, ' ')
    .replace(/(^|\s)ال(?=\S)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function validateSpecialtyInput(
  input: SpecialtyDraftInput,
  existingSpecialties: readonly Specialty[],
  editingSpecialtyId?: string
): SpecialtyValidationResult {
  const cleanName = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  if (!cleanName) {
    return {
      valid: false,
      error: 'يرجى إدخال اسم الاختصاص.',
    };
  }

  const normalizedCandidate = normalizeSpecialtyName(cleanName);
  const duplicate = existingSpecialties.find(
    (spec) =>
      spec.id !== editingSpecialtyId &&
      normalizeSpecialtyName(spec.name) === normalizedCandidate
  );
  if (duplicate) {
    return {
      valid: false,
      error: `اسم الاختصاص "${duplicate.name}" موجود مسبقاً — لا يمكن تكرار اسم الاختصاص.`,
    };
  }

  const rawSeats =
    typeof input.seats === 'string' ? input.seats.trim() : String(input.seats ?? '');
  if (!rawSeats) {
    return {
      valid: false,
      error: 'يرجى إدخال عدد المقاعد المخصصة (0 فأكثر).',
    };
  }

  const parsedSeats = Number(rawSeats);
  if (!Number.isInteger(parsedSeats) || parsedSeats < 0) {
    return {
      valid: false,
      error: 'يجب أن يكون عدد المقاعد رقماً صحيحاً يبدأ من 0 فأكثر.',
    };
  }

  return {
    valid: true,
    name: cleanName,
    seats: parsedSeats,
  };
}

export function buildNewSpecialtyRecord(
  name: string,
  seats: number,
  existingSpecialties: readonly Specialty[]
): Specialty {
  const maxOrder = existingSpecialties.reduce(
    (max, spec) => (spec.order > max ? spec.order : max),
    0
  );
  const uniqueId = `spec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: uniqueId,
    order: maxOrder + 1,
    name: name.trim().replace(/\s+/g, ' '),
    seats: Math.max(0, Math.floor(seats)),
    tags: [],
  };
}
