import test from 'node:test';
import assert from 'node:assert/strict';
import { Doctor, Specialty } from '../types/allocation';
import { runGlobalAllocation } from '../engine/allocator';
import { buildActiveDynamicRankMap } from './doctorRanking';
import {
  getCompletedDoctorsSorted,
  getPendingDoctorsSorted,
} from './allocationViews';
import {
  buildCredentialsExcelRows,
  buildResultsExcelSheets,
} from './importExport';
import {
  buildDoctorStatusAuditSummary,
  filterDoctorsByActiveState,
  getActiveDoctors,
  getInactiveDoctors,
  isDoctorActive,
} from './doctorStatus';

function makeDoc(overrides: Partial<Doctor> & { id: string; seq: number; gpa: number }): Doctor {
  return {
    fullName: `د. اختبار ${overrides.seq}`,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'مستشفى كركوك التعليمي',
    notes: '',
    username: `doc_${overrides.seq}`,
    password: `KRK-PASS${overrides.seq}`,
    preferences: [],
    ...overrides,
  };
}

const sampleSpecialties: Specialty[] = [
  { id: 'spec_derm', order: 1, name: 'الجلدية', seats: 1, tags: [] },
  { id: 'spec_eye', order: 2, name: 'العيون', seats: 1, tags: [] },
  { id: 'spec_int', order: 3, name: 'الباطنية', seats: 2, tags: [] },
];

test('isDoctorActive defaults to true when isActive is undefined or true, and false only when explicitly false', () => {
  const legacyDoc = makeDoc({ id: 'd1', seq: 1, gpa: 85 });
  const activeDoc = makeDoc({ id: 'd2', seq: 2, gpa: 84, isActive: true });
  const inactiveDoc = makeDoc({ id: 'd3', seq: 3, gpa: 83, isActive: false });

  assert.equal(isDoctorActive(legacyDoc), true);
  assert.equal(isDoctorActive(activeDoc), true);
  assert.equal(isDoctorActive(inactiveDoc), false);
  assert.equal(isDoctorActive(null), false);
  assert.equal(isDoctorActive(undefined), false);

  const all = [legacyDoc, activeDoc, inactiveDoc];
  assert.deepEqual(
    getActiveDoctors(all).map((d) => d.id),
    ['d1', 'd2']
  );
  assert.deepEqual(
    getInactiveDoctors(all).map((d) => d.id),
    ['d3']
  );
  assert.deepEqual(
    filterDoctorsByActiveState(all, 'active').map((d) => d.id),
    ['d1', 'd2']
  );
  assert.deepEqual(
    filterDoctorsByActiveState(all, 'inactive').map((d) => d.id),
    ['d3']
  );
  assert.deepEqual(
    filterDoctorsByActiveState(all, 'all').map((d) => d.id),
    ['d1', 'd2', 'd3']
  );
});

test('deactivating a top accepted doctor frees their seat immediately and reallocates it to the next eligible doctor', () => {
  const doc1 = makeDoc({
    id: 'd1',
    seq: 1,
    gpa: 90.5,
    fullName: 'طبيب أول',
    preferences: ['spec_derm', 'spec_eye'],
    isActive: true,
  });
  const doc2 = makeDoc({
    id: 'd2',
    seq: 2,
    gpa: 88.25,
    fullName: 'طبيب ثاني',
    preferences: ['spec_derm', 'spec_eye'],
    isActive: true,
  });
  const doc3 = makeDoc({
    id: 'd3',
    seq: 3,
    gpa: 85.0,
    fullName: 'طبيب ثالث',
    preferences: ['spec_eye', 'spec_int'],
    isActive: true,
  });

  // Before deactivation: d1 -> derm, d2 -> eye, d3 -> int
  const before = runGlobalAllocation(sampleSpecialties, [doc1, doc2, doc3]);
  assert.equal(before.byDoctorId['d1']?.specialtyId, 'spec_derm');
  assert.equal(before.byDoctorId['d2']?.specialtyId, 'spec_eye');
  assert.equal(before.byDoctorId['d3']?.specialtyId, 'spec_int');
  assert.equal(before.filledSeats, 3);

  // Deactivate d1: d1 excluded, d2 promoted to derm, d3 promoted to eye!
  const afterDeactivate = runGlobalAllocation(sampleSpecialties, [
    { ...doc1, isActive: false },
    doc2,
    doc3,
  ]);
  assert.equal(afterDeactivate.byDoctorId['d1'], undefined);
  assert.equal(afterDeactivate.byDoctorId['d2']?.specialtyId, 'spec_derm');
  assert.equal(afterDeactivate.byDoctorId['d2']?.matchedChoiceRank, 1);
  assert.equal(afterDeactivate.byDoctorId['d3']?.specialtyId, 'spec_eye');
  assert.equal(afterDeactivate.byDoctorId['d3']?.matchedChoiceRank, 1);
  assert.equal(afterDeactivate.filledSeats, 2);
  assert.deepEqual(afterDeactivate.bySpecialtyId['spec_derm'], ['d2']);
  assert.deepEqual(afterDeactivate.bySpecialtyId['spec_eye'], ['d3']);
  assert.deepEqual(afterDeactivate.bySpecialtyId['spec_int'], []);

  // Reactivate d1: restores exact original allocation
  const afterReactivate = runGlobalAllocation(sampleSpecialties, [
    { ...doc1, isActive: true },
    doc2,
    doc3,
  ]);
  assert.equal(afterReactivate.byDoctorId['d1']?.specialtyId, 'spec_derm');
  assert.equal(afterReactivate.byDoctorId['d2']?.specialtyId, 'spec_eye');
  assert.equal(afterReactivate.byDoctorId['d3']?.specialtyId, 'spec_int');
});

test('deactivating one of two tied doctors resolves the tie automatically for the remaining active doctor', () => {
  const tied1 = makeDoc({
    id: 't1',
    seq: 1,
    gpa: 80.1234,
    preferences: ['spec_derm', 'spec_eye'],
    isActive: true,
  });
  const tied2 = makeDoc({
    id: 't2',
    seq: 2,
    gpa: 80.1234,
    preferences: ['spec_derm', 'spec_eye'],
    isActive: true,
  });

  const conflicted = runGlobalAllocation(sampleSpecialties, [tied1, tied2]);
  assert.equal(conflicted.conflicts.length, 1);
  assert.equal(conflicted.byDoctorId['t1']?.status, 'tie_pending');
  assert.equal(conflicted.byDoctorId['t2']?.status, 'tie_pending');

  const resolvedByDeactivation = runGlobalAllocation(sampleSpecialties, [
    { ...tied1, isActive: false },
    tied2,
  ]);
  assert.equal(resolvedByDeactivation.conflicts.length, 0);
  assert.equal(resolvedByDeactivation.byDoctorId['t1'], undefined);
  assert.equal(resolvedByDeactivation.byDoctorId['t2']?.status, 'accepted');
  assert.equal(resolvedByDeactivation.byDoctorId['t2']?.specialtyId, 'spec_derm');
});

test('dynamic active ranks, public views, and Excel exports exclude inactive doctors with gap-free numbering', () => {
  const docs: Doctor[] = [
    makeDoc({
      id: 'd1',
      seq: 1,
      gpa: 91,
      fullName: 'الأول النشط',
      preferences: ['spec_derm'],
      isActive: true,
    }),
    makeDoc({
      id: 'd2',
      seq: 2,
      gpa: 89,
      fullName: 'الثاني الموقوف',
      preferences: ['spec_eye'],
      isActive: false,
    }),
    makeDoc({
      id: 'd3',
      seq: 3,
      gpa: 87,
      fullName: 'الثالث النشط',
      preferences: ['spec_eye'],
      isActive: true,
    }),
    makeDoc({
      id: 'd4',
      seq: 4,
      gpa: 82,
      fullName: 'الرابع الموقوف بدون رغبات',
      preferences: [],
      isActive: false,
    }),
    makeDoc({
      id: 'd5',
      seq: 5,
      gpa: 79,
      fullName: 'الخامس النشط بدون رغبات',
      preferences: [],
      isActive: true,
    }),
  ];

  const rankMap = buildActiveDynamicRankMap(docs);
  assert.equal(rankMap.size, 3);
  assert.equal(rankMap.get('d1'), 1);
  assert.equal(rankMap.get('d2'), undefined);
  assert.equal(rankMap.get('d3'), 2);
  assert.equal(rankMap.get('d4'), undefined);
  assert.equal(rankMap.get('d5'), 3);

  const allocation = runGlobalAllocation(sampleSpecialties, docs);

  // Completed & Pending views exclude inactive doctors
  const completed = getCompletedDoctorsSorted(docs, allocation, '');
  assert.equal(completed.totalCompletedCount, 2);
  assert.deepEqual(
    completed.filteredCompleted.map((d) => d.id),
    ['d1', 'd3']
  );

  const pending = getPendingDoctorsSorted(docs, '');
  assert.equal(pending.totalPendingCount, 1);
  assert.deepEqual(
    pending.filteredPending.map((d) => d.id),
    ['d5']
  );

  // Search query matching an inactive doctor's name returns nothing
  const searchInactiveCompleted = getCompletedDoctorsSorted(docs, allocation, 'الموقوف');
  assert.equal(searchInactiveCompleted.filteredCompleted.length, 0);
  const searchInactivePending = getPendingDoctorsSorted(docs, 'الموقوف');
  assert.equal(searchInactivePending.filteredPending.length, 0);

  // Excel credentials exclude inactive doctors and renumber 1..3
  const credRows = buildCredentialsExcelRows(docs);
  assert.equal(credRows.length, 3);
  assert.deepEqual(
    credRows.map((r) => [r['التسلسل'], r['الاسم الكامل']]),
    [
      [1, 'الأول النشط'],
      [2, 'الثالث النشط'],
      [3, 'الخامس النشط بدون رغبات'],
    ]
  );

  // Excel results exclude inactive doctors and renumber 1..3
  const { detailedRows, waitlistRows } = buildResultsExcelSheets(
    sampleSpecialties,
    docs,
    allocation
  );
  assert.equal(detailedRows.length, 3);
  assert.deepEqual(
    detailedRows.map((r) => [r['التسلسل'], r['الاسم الكامل']]),
    [
      [1, 'الأول النشط'],
      [2, 'الثالث النشط'],
      [3, 'الخامس النشط بدون رغبات'],
    ]
  );
  assert.equal(waitlistRows.length, 1);
  assert.equal(waitlistRows[0]['الاسم الكامل'], 'الخامس النشط بدون رغبات');
  assert.equal(waitlistRows[0]['التسلسل'], 3);
});

test('buildDoctorStatusAuditSummary includes doctor name, GPA, and optional reason cleanly', () => {
  const withReason = buildDoctorStatusAuditSummary(
    'deactivate',
    { fullName: 'د. سارة علي', gpa: 82.5 },
    'انسحاب من التقديم'
  );
  assert.ok(withReason.includes('د. سارة علي'));
  assert.ok(withReason.includes('82.5'));
  assert.ok(withReason.includes('انسحاب من التقديم'));

  const withoutReason = buildDoctorStatusAuditSummary(
    'deactivate',
    { fullName: 'د. سارة علي', gpa: 82.5 },
    '   '
  );
  assert.ok(withoutReason.includes('د. سارة علي'));
  assert.ok(!withoutReason.includes('السبب:'));

  const reactivated = buildDoctorStatusAuditSummary(
    'reactivate',
    { fullName: 'د. سارة علي', gpa: 82.5 }
  );
  assert.ok(reactivated.includes('إعادة تفعيل'));
  assert.ok(reactivated.includes('د. سارة علي'));
});
