import test from 'node:test';
import assert from 'node:assert/strict';
import { AllocationResult, Doctor, Specialty } from '../types/allocation';
import {
  buildSubmissionReceiptData,
  buildWhatsAppReceiptText,
  buildWhatsAppShareUrl,
  computeSpecialtyCompetitionStats,
  generateReceiptReferenceCode,
  movePreferenceByOffset,
  movePreferenceToTop,
} from './doctorPortalEnhancements';

const makeSpec = (id: string, order: number, name: string, seats: number): Specialty => ({
  id,
  order,
  name,
  seats,
  tags: [],
});

const makeDoctor = (
  id: string,
  seq: number,
  fullName: string,
  gpa: number,
  preferences: string[],
  isActive = true
): Doctor => ({
  id,
  seq,
  fullName,
  gpa,
  gender: 'ذكر',
  residence: 'كركوك',
  workplace: 'مستشفى كركوك العام',
  notes: '',
  username: id,
  password: 'secret',
  preferences,
  isActive,
});

test('movePreferenceToTop moves chosen item to rank #1 immutably', () => {
  const initial = ['s1', 's2', 's3', 's4'];
  const moved = movePreferenceToTop(initial, 2);
  assert.deepEqual(moved, ['s3', 's1', 's2', 's4']);
  assert.deepEqual(initial, ['s1', 's2', 's3', 's4']);

  // Index 0 or out-of-bounds returns equivalent copy
  assert.deepEqual(movePreferenceToTop(initial, 0), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(movePreferenceToTop(initial, 10), ['s1', 's2', 's3', 's4']);
});

test('movePreferenceByOffset shifts item up and down safely', () => {
  const initial = ['s1', 's2', 's3'];
  assert.deepEqual(movePreferenceByOffset(initial, 1, -1), ['s2', 's1', 's3']);
  assert.deepEqual(movePreferenceByOffset(initial, 1, 1), ['s1', 's3', 's2']);
  assert.deepEqual(movePreferenceByOffset(initial, 0, -1), ['s1', 's2', 's3']);
  assert.deepEqual(movePreferenceByOffset(initial, 2, 1), ['s1', 's2', 's3']);
});

test('generateReceiptReferenceCode and buildSubmissionReceiptData produce structured official receipt', () => {
  const specs = [
    makeSpec('s1', 1, 'الباطنية', 5),
    makeSpec('s2', 2, 'الجراحة العامة', 4),
  ];
  const doc = makeDoctor('doc_14', 14, 'د. أحمد كريم علي', 78.45678, ['s2', 's1']);
  const fixedDate = new Date('2026-07-15T10:30:45.000Z');

  const code = generateReceiptReferenceCode(doc, doc.preferences, fixedDate);
  assert.match(code, /^KHD-2026-014-[A-Z0-9]{4}$/);

  const receipt = buildSubmissionReceiptData({
    doctor: doc,
    dynamicRank: 3,
    preferences: ['s2', 's1'],
    specialties: specs,
    savedAt: fixedDate,
  });

  assert.equal(receipt.referenceCode, code);
  assert.equal(receipt.doctorName, 'د. أحمد كريم علي');
  assert.equal(receipt.dynamicRank, 3);
  assert.equal(receipt.gpa, 78.45678);
  assert.deepEqual(receipt.preferences, [
    { rank: 1, specialtyId: 's2', specialtyName: 'الجراحة العامة' },
    { rank: 2, specialtyId: 's1', specialtyName: 'الباطنية' },
  ]);

  const waText = buildWhatsAppReceiptText(receipt);
  assert.ok(waText.includes(code));
  assert.ok(waText.includes('د. أحمد كريم علي'));
  assert.ok(waText.includes('78.45678'));
  assert.ok(waText.includes('#3'));
  assert.ok(waText.includes('1. الجراحة العامة'));
  assert.ok(waText.includes('2. الباطنية'));

  const waUrl = buildWhatsAppShareUrl(receipt);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.equal(decodeURIComponent(waUrl.replace('https://wa.me/?text=', '')), waText);
});

test('computeSpecialtyCompetitionStats counts active first choices and classifies high/close/low/unavailable', () => {
  const specs = [
    makeSpec('s_open', 1, 'الطب الباطني', 3),
    makeSpec('s_higher_than_cutoff', 2, 'طب الأطفال', 1),
    makeSpec('s_close', 3, 'الأشعة', 1),
    makeSpec('s_hard', 4, 'الجلدية', 1),
    makeSpec('s_mine', 5, 'الجراحة العامة', 1),
    makeSpec('s_zero', 6, 'الطب النووي', 0),
  ];

  const currentDoc = makeDoctor('d_me', 10, 'د. سارة', 75.0, ['s_mine']);
  const otherDoctors: Doctor[] = [
    currentDoc,
    makeDoctor('d_high', 1, 'د. علي', 82.0, ['s_hard']),
    makeDoctor('d_close', 2, 'د. نور', 76.2, ['s_close']),
    makeDoctor('d_low', 3, 'د. زيد', 71.5, ['s_higher_than_cutoff']),
    makeDoctor('d_open1', 4, 'د. عمر', 74.0, ['s_open']),
    makeDoctor('d_inactive', 5, 'د. موقوف', 90.0, ['s_open'], false),
  ];

  const allocation: AllocationResult = {
    byDoctorId: {
      d_me: {
        doctorId: 'd_me',
        status: 'accepted',
        specialtyId: 's_mine',
        specialtyName: 'الجراحة العامة',
        matchedChoiceRank: 1,
      },
      d_high: {
        doctorId: 'd_high',
        status: 'accepted',
        specialtyId: 's_hard',
        specialtyName: 'الجلدية',
        matchedChoiceRank: 1,
      },
      d_close: {
        doctorId: 'd_close',
        status: 'accepted',
        specialtyId: 's_close',
        specialtyName: 'الأشعة',
        matchedChoiceRank: 1,
      },
      d_low: {
        doctorId: 'd_low',
        status: 'accepted',
        specialtyId: 's_higher_than_cutoff',
        specialtyName: 'طب الأطفال',
        matchedChoiceRank: 1,
      },
      d_open1: {
        doctorId: 'd_open1',
        status: 'accepted',
        specialtyId: 's_open',
        specialtyName: 'الطب الباطني',
        matchedChoiceRank: 1,
      },
    },
    bySpecialtyId: {
      s_open: ['d_open1'],
      s_higher_than_cutoff: ['d_low'],
      s_close: ['d_close'],
      s_hard: ['d_high'],
      s_mine: ['d_me'],
      s_zero: [],
    },
    waitlistDoctorIds: [],
    tiePendingDoctorIds: [],
    conflicts: [],
    remainingSeatsBySpecialty: {
      s_open: 2,
      s_higher_than_cutoff: 0,
      s_close: 0,
      s_hard: 0,
      s_mine: 0,
      s_zero: 0,
    },
    heldSeatsBySpecialty: {
      s_open: 0,
      s_higher_than_cutoff: 0,
      s_close: 0,
      s_hard: 0,
      s_mine: 0,
      s_zero: 0,
    },
    totalSeats: 7,
    filledSeats: 5,
    heldSeats: 0,
  };

  const stats = computeSpecialtyCompetitionStats(specs, otherDoctors, allocation, currentDoc);

  // Inactive doctor choosing s_open as first choice must NOT be counted
  assert.equal(stats.s_open.firstChoiceCount, 1);
  assert.equal(stats.s_open.level, 'high');
  assert.equal(stats.s_open.remainingSeats, 2);

  // Doctor's GPA (75.0) > cutoff (71.5) -> high (green)
  assert.equal(stats.s_higher_than_cutoff.level, 'high');
  assert.equal(stats.s_higher_than_cutoff.cutoffGpa, 71.5);

  // Doctor's GPA (75.0) is within 1.5 of cutoff (76.2) -> close (yellow)
  assert.equal(stats.s_close.level, 'close');
  assert.equal(stats.s_close.cutoffGpa, 76.2);

  // Doctor's GPA (75.0) is far below cutoff (82.0) -> low (red)
  assert.equal(stats.s_hard.level, 'low');
  assert.equal(stats.s_hard.cutoffGpa, 82.0);

  // Doctor is already accepted in s_mine -> high (green)
  assert.equal(stats.s_mine.level, 'high');

  // 0 seats -> unavailable
  assert.equal(stats.s_zero.level, 'unavailable');
});
