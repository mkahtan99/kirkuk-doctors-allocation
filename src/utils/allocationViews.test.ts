import test from 'node:test';
import assert from 'node:assert/strict';
import { runGlobalAllocation } from '../engine/allocator';
import { Doctor, Specialty } from '../types/allocation';
import {
  buildMinPreferencesAuditSummary,
  canSubmitDoctorPreferences,
  formatArabicSpecialtiesLabel,
  getCompletedDoctorsSorted,
  getPendingDoctorsSorted,
  MIN_DOCTOR_PREFERENCES,
  resolveMinPreferences,
  validateMinPreferencesInput,
} from './allocationViews';

function makeSpec(id: string, order: number, name: string, seats: number): Specialty {
  return { id, order, name, seats, tags: ['MAJOR'] };
}

function makeDoc(
  id: string,
  seq: number,
  fullName: string,
  gpa: number,
  preferences: string[]
): Doctor {
  return {
    id,
    seq,
    fullName,
    gpa,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'دائرة صحة كركوك',
    notes: '',
    username: id,
    password: '123',
    preferences,
  };
}

test('excludes unsubmitted doctors and sorts completed doctors strictly descending by GPA', () => {
  const specs = [makeSpec('sp1', 1, 'الباطنية', 1), makeSpec('sp2', 2, 'الجراحة', 1)];
  const doctors = [
    makeDoc('d1', 1, 'طبيب لم يقدم', 88.5, []),
    makeDoc('d2', 2, 'طبيب ثاني', 75.12345, ['sp1', 'sp2']),
    makeDoc('d3', 3, 'طبيب أول', 82.9, ['sp1']),
    makeDoc('d4', 4, 'طبيب احتياط', 60.5, ['sp1']),
  ];
  const allocation = runGlobalAllocation(specs, doctors, {});

  const { totalCompletedCount, filteredCompleted } = getCompletedDoctorsSorted(
    doctors,
    allocation
  );
  assert.equal(totalCompletedCount, 3);
  assert.deepEqual(
    filteredCompleted.map((d) => d.id),
    ['d3', 'd2', 'd4']
  );

  const searchRes = getCompletedDoctorsSorted(doctors, allocation, 'الباطنية');
  assert.equal(searchRes.totalCompletedCount, 3);
  assert.deepEqual(
    searchRes.filteredCompleted.map((d) => d.id),
    ['d3']
  );
});

test('getPendingDoctorsSorted returns unsubmitted doctors sorted descending by GPA and supports search', () => {
  const doctors = [
    makeDoc('d1', 1, 'طبيب مؤجل أ', 88.5, []),
    makeDoc('d2', 2, 'طبيب مكتمل', 75.12345, ['sp1', 'sp2']),
    makeDoc('d3', 3, 'طبيب مكتمل آخر', 82.9, ['sp1']),
    makeDoc('d4', 4, 'طبيب مؤجل ب', 91.25, []),
    makeDoc('d5', 5, 'طبيب مؤجل ج', 64.1, []),
  ];

  const { totalPendingCount, filteredPending } = getPendingDoctorsSorted(doctors);
  assert.equal(totalPendingCount, 3);
  // Total completed + pending must equal total doctors
  const completedRes = getCompletedDoctorsSorted(doctors, {
    byDoctorId: {},
    bySpecialtyId: {},
    remainingSeatsBySpecialty: {},
    heldSeatsBySpecialty: {},
    conflicts: [],
    tiePendingDoctorIds: [],
    waitlistDoctorIds: [],
    filledSeats: 0,
    totalSeats: 0,
    heldSeats: 0,
  });
  assert.equal(totalPendingCount + completedRes.totalCompletedCount, doctors.length);

  // Sorted strictly descending by GPA: d4 (91.25) -> d1 (88.5) -> d5 (64.1)
  assert.deepEqual(
    filteredPending.map((d) => d.id),
    ['d4', 'd1', 'd5']
  );

  // Search by name
  const byName = getPendingDoctorsSorted(doctors, 'مؤجل ب');
  assert.equal(byName.filteredPending.length, 1);
  assert.equal(byName.filteredPending[0].id, 'd4');

  // Search by GPA
  const byGpa = getPendingDoctorsSorted(doctors, '64.1');
  assert.equal(byGpa.filteredPending.length, 1);
  assert.equal(byGpa.filteredPending[0].id, 'd5');
});

test('enforces minimum 10 specialties by default and supports dynamic admin minPreferences (1..32)', () => {
  assert.equal(MIN_DOCTOR_PREFERENCES, 10);
  assert.equal(resolveMinPreferences(undefined), 10);
  assert.equal(resolveMinPreferences(0), 10);
  assert.equal(resolveMinPreferences(33), 10);
  assert.equal(resolveMinPreferences(12), 12);
  assert.equal(resolveMinPreferences(1), 1);
  assert.equal(resolveMinPreferences(32), 32);

  assert.equal(canSubmitDoctorPreferences([]), false);
  assert.equal(canSubmitDoctorPreferences(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9']), false);
  assert.equal(
    canSubmitDoctorPreferences(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10']),
    true
  );

  // Dynamic thresholds
  assert.equal(canSubmitDoctorPreferences(['s1', 's2', 's3'], 5), false);
  assert.equal(canSubmitDoctorPreferences(['s1', 's2', 's3', 's4', 's5'], 5), true);
  assert.equal(
    canSubmitDoctorPreferences(
      Array.from({ length: 11 }, (_, i) => `s${i + 1}`),
      12
    ),
    false
  );
  assert.equal(
    canSubmitDoctorPreferences(
      Array.from({ length: 12 }, (_, i) => `s${i + 1}`),
      12
    ),
    true
  );

  assert.equal(validateMinPreferencesInput('').valid, false);
  assert.equal(validateMinPreferencesInput('0').valid, false);
  assert.equal(validateMinPreferencesInput('33').valid, false);
  assert.equal(validateMinPreferencesInput('5.5').valid, false);
  assert.deepEqual(validateMinPreferencesInput('15'), { valid: true, value: 15 });

  assert.equal(formatArabicSpecialtiesLabel(1), 'اختصاص واحد');
  assert.equal(formatArabicSpecialtiesLabel(2), 'اختصاصين');
  assert.equal(formatArabicSpecialtiesLabel(10), '10 اختصاصات');
  assert.equal(formatArabicSpecialtiesLabel(12), '12 اختصاصاً');
  assert.match(buildMinPreferencesAuditSummary(10, 12), /10.*12/);
});
