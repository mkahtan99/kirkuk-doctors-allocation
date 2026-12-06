import test from 'node:test';
import assert from 'node:assert/strict';
import { Doctor, Specialty } from '../types/allocation';
import { runGlobalAllocation } from '../engine/allocator';
import {
  buildTrialAuditSummary,
  buildTrialSeatsBackup,
  computeTrialSeatDiffs,
  isTrialModeActive,
  restoreSpecialtiesFromBackup,
  sanitizeTrialSeatsBackup,
} from './trialSeatsMode';

const baseSpecialties: Specialty[] = [
  { id: 'spec_01', order: 1, name: 'الباطنية', seats: 14, tags: ['MAJOR'] },
  { id: 'spec_05', order: 5, name: 'الجلدية', seats: 1, tags: ['MINOR'] },
  { id: 'spec_06', order: 6, name: 'العيون', seats: 2, tags: ['MINOR'] },
];

const sampleDoctors: Doctor[] = [
  {
    id: 'd1',
    seq: 1,
    fullName: 'طبيب أول',
    gpa: 90,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'مستشفى كركوك',
    notes: '',
    username: 'd1',
    password: 'p1',
    preferences: ['spec_05', 'spec_06'],
    isActive: true,
  },
  {
    id: 'd2',
    seq: 2,
    fullName: 'طبيب ثاني',
    gpa: 88,
    gender: 'أنثى',
    residence: 'كركوك',
    workplace: 'مستشفى كركوك',
    notes: '',
    username: 'd2',
    password: 'p2',
    preferences: ['spec_05', 'spec_06'],
    isActive: true,
  },
];

test('buildTrialSeatsBackup snapshots all specialty seat counts and sanitizeTrialSeatsBackup validates cleanly', () => {
  const backup = buildTrialSeatsBackup(baseSpecialties);
  assert.deepEqual(backup, { spec_01: 14, spec_05: 1, spec_06: 2 });

  assert.deepEqual(sanitizeTrialSeatsBackup(backup), backup);
  assert.equal(sanitizeTrialSeatsBackup(null), null);
  assert.equal(sanitizeTrialSeatsBackup({}), null);
  assert.equal(sanitizeTrialSeatsBackup([]), null);
  assert.deepEqual(
    sanitizeTrialSeatsBackup({ spec_01: 12, bad: -3, nope: 'abc' }),
    { spec_01: 12 }
  );
});

test('computeTrialSeatDiffs and restoreSpecialtiesFromBackup track changes accurately and restore exact original seats', () => {
  const backup = buildTrialSeatsBackup(baseSpecialties);
  const trialSpecs: Specialty[] = baseSpecialties.map((s) =>
    s.id === 'spec_05'
      ? { ...s, seats: 2 }
      : s.id === 'spec_01'
        ? { ...s, seats: 12 }
        : s
  );

  const summary = computeTrialSeatDiffs(trialSpecs, backup);
  assert.equal(summary.changedCount, 2);
  assert.equal(summary.totalOriginalSeats, 17);
  assert.equal(summary.totalCurrentSeats, 16);
  assert.equal(summary.totalDelta, -1);
  assert.deepEqual(
    summary.diffs.map((d) => [d.specialtyId, d.originalSeats, d.currentSeats, d.delta]),
    [
      ['spec_01', 14, 12, -2],
      ['spec_05', 1, 2, 1],
    ]
  );

  // Live allocation reflects trial seat increase immediately
  const trialAlloc = runGlobalAllocation(trialSpecs, sampleDoctors);
  assert.equal(trialAlloc.byDoctorId['d1']?.specialtyId, 'spec_05');
  assert.equal(trialAlloc.byDoctorId['d2']?.specialtyId, 'spec_05');

  // Reverting from backup restores exact seats and original allocation
  const restored = restoreSpecialtiesFromBackup(trialSpecs, backup);
  assert.deepEqual(
    restored.map((s) => [s.id, s.seats, s.tags]),
    [
      ['spec_01', 14, ['MAJOR']],
      ['spec_05', 1, ['MINOR']],
      ['spec_06', 2, ['MINOR']],
    ]
  );
  const revertedAlloc = runGlobalAllocation(restored, sampleDoctors);
  assert.equal(revertedAlloc.byDoctorId['d1']?.specialtyId, 'spec_05');
  assert.equal(revertedAlloc.byDoctorId['d2']?.specialtyId, 'spec_06');
});

test('buildTrialAuditSummary and isTrialModeActive produce expected states and audit messages', () => {
  assert.equal(isTrialModeActive(undefined), false);
  assert.equal(
    isTrialModeActive({
      submissionOpen: true,
      isFinalized: false,
      showTagsPublicly: true,
      adminPassword: 'admin',
      finalizedAt: null,
      isTrialMode: true,
    }),
    true
  );

  const backup = buildTrialSeatsBackup(baseSpecialties);
  const trialSpecs = baseSpecialties.map((s) =>
    s.id === 'spec_05' ? { ...s, seats: 3 } : s
  );
  const diffSummary = computeTrialSeatDiffs(trialSpecs, backup);

  const startMsg = buildTrialAuditSummary('start', diffSummary);
  const revertMsg = buildTrialAuditSummary('revert', diffSummary);
  const approveMsg = buildTrialAuditSummary('approve', diffSummary);

  assert.ok(startMsg.includes('تفعيل الوضع التجريبي'));
  assert.ok(revertMsg.includes('استرجاع المقاعد الأصلية'));
  assert.ok(revertMsg.includes('الجلدية: 1 → 3'));
  assert.ok(approveMsg.includes('اعتماد التعديل التجريبي'));
  assert.ok(approveMsg.includes('17 → 19'));
});
