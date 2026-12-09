import test from 'node:test';
import assert from 'node:assert/strict';
import { runGlobalAllocation } from '../engine/allocator';
import { Doctor, Specialty } from '../types/allocation';
import {
  buildOfficialGpaReportRows,
  buildOfficialReportSummary,
  buildOfficialSpecialtyGroups,
  formatOfficialPrintTimestamp,
  OFFICIAL_PRINT_SIGNATURES,
} from './officialPrintReport';

const specialties: Specialty[] = [
  { id: 'sp_1', order: 1, name: 'الباطنية', seats: 1, tags: ['MAJOR'] },
  { id: 'sp_2', order: 2, name: 'الجراحة العامة', seats: 1, tags: ['MAJOR'] },
  { id: 'sp_3', order: 3, name: 'النسائية', seats: 0, tags: [] },
];

const doctors: Doctor[] = [
  {
    id: 'd1',
    seq: 1,
    fullName: 'د. أحمد الأول',
    gpa: 92.34567,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'مستشفى آزادي',
    notes: '',
    username: 'doc01',
    password: 'pw1',
    preferences: ['sp_1', 'sp_2'],
    isActive: true,
  },
  {
    id: 'd2',
    seq: 2,
    fullName: 'د. سارة الثانية',
    gpa: 88.5,
    gender: 'أنثى',
    residence: 'كركوك',
    workplace: 'مستشفى كركوك العام',
    notes: '',
    username: 'doc02',
    password: 'pw2',
    preferences: ['sp_1', 'sp_2'],
    isActive: true,
  },
  {
    id: 'd3',
    seq: 3,
    fullName: 'د. عمر غير مكتمل',
    gpa: 85.125,
    gender: 'ذكر',
    residence: 'الحويجة',
    workplace: 'قطاع الحويجة',
    notes: '',
    username: 'doc03',
    password: 'pw3',
    preferences: [],
    isActive: true,
  },
  {
    id: 'd4',
    seq: 4,
    fullName: 'د. موقوف معطّل',
    gpa: 99.9,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'مستشفى آزادي',
    notes: '',
    username: 'doc04',
    password: 'pw4',
    preferences: ['sp_1'],
    isActive: false,
  },
];

test('buildOfficialGpaReportRows excludes inactive doctors and preserves exact GPA order and matched choice', () => {
  const allocation = runGlobalAllocation(specialties, doctors, {});
  const rows = buildOfficialGpaReportRows(doctors, allocation);

  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.map((r) => r.doctorId),
    ['d1', 'd2', 'd3']
  );

  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].gpaFormatted, '92.34567');
  assert.equal(rows[0].specialtyName, 'الباطنية');
  assert.equal(rows[0].matchedChoiceRank, 1);
  assert.equal(rows[0].choiceRankLabel, 'الرغبة #1');

  assert.equal(rows[1].rank, 2);
  assert.equal(rows[1].specialtyName, 'الجراحة العامة');
  assert.equal(rows[1].matchedChoiceRank, 2);
  assert.equal(rows[1].choiceRankLabel, 'الرغبة #2');

  assert.equal(rows[2].rank, 3);
  assert.equal(rows[2].status, 'not_submitted');
  assert.equal(rows[2].specialtyName, 'لم يكمل التقديم');
  assert.equal(rows[2].choiceRankLabel, '—');
});

test('buildOfficialSpecialtyGroups groups accepted active doctors by specialty order and lists unallocated separately', () => {
  const allocation = runGlobalAllocation(specialties, doctors, {});
  const { groups, unallocatedRows } = buildOfficialSpecialtyGroups(
    specialties,
    doctors,
    allocation
  );

  assert.equal(groups.length, 3);
  assert.equal(groups[0].specialty.name, 'الباطنية');
  assert.equal(groups[0].rows.length, 1);
  assert.equal(groups[0].rows[0].doctorId, 'd1');
  assert.equal(groups[0].rows[0].specialtyIndex, 1);

  assert.equal(groups[1].specialty.name, 'الجراحة العامة');
  assert.equal(groups[1].rows.length, 1);
  assert.equal(groups[1].rows[0].doctorId, 'd2');

  assert.equal(groups[2].specialty.name, 'النسائية');
  assert.equal(groups[2].seats, 0);
  assert.equal(groups[2].rows.length, 0);

  assert.equal(unallocatedRows.length, 1);
  assert.equal(unallocatedRows[0].doctorId, 'd3');
});

test('buildOfficialReportSummary counts only active doctors and exposes exact seat metrics', () => {
  const allocation = runGlobalAllocation(specialties, doctors, {});
  const summary = buildOfficialReportSummary(doctors, allocation);

  assert.equal(summary.activeDoctorsCount, 3);
  assert.equal(summary.completedDoctorsCount, 2);
  assert.equal(summary.pendingDoctorsCount, 1);
  assert.equal(summary.totalSeats, 2);
  assert.equal(summary.filledSeats, 2);
  assert.equal(summary.vacantSeats, 0);
  assert.equal(summary.conflictsCount, 0);
});

test('official signature footer defines the exact 4 required official roles and timestamp formats cleanly', () => {
  assert.deepEqual(
    OFFICIAL_PRINT_SIGNATURES.map((s) => s.role),
    [
      'عضو اللجنة',
      'عضو اللجنة',
      'مسؤول شعبة التدريب والتطوير',
      'مصادقة مدير عام دائرة صحة كركوك',
    ]
  );
  const ts = formatOfficialPrintTimestamp(new Date('2026-05-15T10:30:00Z'));
  assert.ok(ts.length > 5);
});
