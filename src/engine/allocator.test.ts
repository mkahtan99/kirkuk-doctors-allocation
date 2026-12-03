import test from 'node:test';
import assert from 'node:assert/strict';
import { runGlobalAllocation } from './allocator';
import { Doctor, Specialty } from '../types/allocation';

const makeSpecs = (): Specialty[] => [
  { id: 's1', order: 1, name: 'الباطنية', seats: 1, tags: ['MAJOR'] },
  { id: 's2', order: 2, name: 'الجراحة العامة', seats: 1, tags: ['MAJOR'] },
  { id: 's3', order: 3, name: 'الجلدية', seats: 0, tags: ['MINOR'] },
];

const makeDoc = (
  id: string,
  seq: number,
  gpa: number,
  preferences: string[],
  gender: 'ذكر' | 'أنثى' = 'ذكر'
): Doctor => ({
  id,
  seq,
  fullName: `د. ${id}`,
  gpa,
  gender,
  residence: 'كركوك',
  workplace: 'مستشفى كركوك التعليمي',
  notes: '',
  username: id,
  password: '123',
  preferences,
});

test('assigns strictly by descending GPA without gender quota', () => {
  const specs = makeSpecs();
  const docs = [
    makeDoc('d1', 1, 82.5, ['s1', 's2'], 'ذكر'),
    makeDoc('d2', 2, 91.2, ['s1', 's2'], 'أنثى'),
    makeDoc('d3', 3, 79.0, ['s2'], 'أنثى'),
  ];

  const res = runGlobalAllocation(specs, docs);
  assert.equal(res.byDoctorId['d2'].specialtyId, 's1');
  assert.equal(res.byDoctorId['d2'].matchedChoiceRank, 1);
  assert.equal(res.byDoctorId['d1'].specialtyId, 's2');
  assert.equal(res.byDoctorId['d1'].matchedChoiceRank, 2);
  assert.equal(res.byDoctorId['d3'].status, 'waitlist');
  assert.equal(res.conflicts.length, 0);
});

test('skips 0-seat specialties without granting seats', () => {
  const specs = makeSpecs();
  const docs = [makeDoc('d1', 1, 95.0, ['s3', 's1'])];
  const res = runGlobalAllocation(specs, docs);
  assert.equal(res.byDoctorId['d1'].specialtyId, 's1');
  assert.equal(res.byDoctorId['d1'].matchedChoiceRank, 2);
  assert.equal(res.bySpecialtyId['s3'].length, 0);
});

test('halts auto-assignment and holds contested seat when two doctors tie on last seat', () => {
  const specs = makeSpecs();
  const docs = [
    makeDoc('d1', 1, 88.5, ['s1', 's2']),
    makeDoc('d2', 2, 88.5, ['s1', 's2']),
    makeDoc('d3', 3, 80.0, ['s1', 's2']),
  ];

  const res = runGlobalAllocation(specs, docs);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].specialtyId, 's1');
  assert.deepEqual(res.conflicts[0].tiedDoctorIds, ['d1', 'd2']);
  assert.equal(res.byDoctorId['d1'].status, 'tie_pending');
  assert.equal(res.byDoctorId['d2'].status, 'tie_pending');
  // Contested s1 seat must be held so d3 cannot steal s1! d3 gets s2 instead.
  assert.equal(res.heldSeatsBySpecialty['s1'], 1);
  assert.equal(res.bySpecialtyId['s1'].length, 0);
  assert.equal(res.byDoctorId['d3'].specialtyId, 's2');
});

test('resolves tie cleanly when admin provides manual priority order and cascades loser', () => {
  const specs = makeSpecs();
  const docs = [
    makeDoc('d1', 1, 88.5, ['s1', 's2']),
    makeDoc('d2', 2, 88.5, ['s1', 's2']),
    makeDoc('d3', 3, 80.0, ['s1', 's2']),
  ];

  const conflictId = '88.500000__s1';
  const res = runGlobalAllocation(specs, docs, {
    [conflictId]: ['d2', 'd1'],
  });

  assert.equal(res.conflicts.length, 0);
  assert.equal(res.byDoctorId['d2'].specialtyId, 's1');
  assert.equal(res.byDoctorId['d1'].specialtyId, 's2');
  assert.equal(res.byDoctorId['d3'].status, 'waitlist');
});

test('detects cascading tie if loser of resolved tie competes with another same-GPA doctor', () => {
  const specs: Specialty[] = [
    { id: 's1', order: 1, name: 'الباطنية', seats: 1, tags: [] },
    { id: 's2', order: 2, name: 'الجراحة', seats: 1, tags: [] },
  ];
  const docs = [
    makeDoc('d1', 1, 88.5, ['s1', 's2']),
    makeDoc('d2', 2, 88.5, ['s1', 's2']),
    makeDoc('d3', 3, 88.5, ['s2']),
  ];

  // Admin gave s1 to d1. Now d2 cascades to s2, where d3 (same GPA 88.5) also wants s2!
  const res = runGlobalAllocation(specs, docs, {
    '88.500000__s1': ['d1', 'd2'],
  });

  assert.equal(res.byDoctorId['d1'].specialtyId, 's1');
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].specialtyId, 's2');
  assert.deepEqual(res.conflicts[0].tiedDoctorIds, ['d2', 'd3']);
});
