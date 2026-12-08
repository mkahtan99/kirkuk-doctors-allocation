import test from 'node:test';
import assert from 'node:assert/strict';
import { runGlobalAllocation } from '../engine/allocator';
import { Doctor, Specialty } from '../types/allocation';
import {
  buildDoctorPreferenceRows,
  formatDoctorPreferencesClipboardText,
} from './doctorPreferencesModal';

const SPECS: Specialty[] = [
  { id: 'sp1', order: 1, name: 'الباطنية', seats: 1, tags: ['MAJOR'] },
  { id: 'sp2', order: 2, name: 'الجراحة العامة', seats: 1, tags: ['MAJOR'] },
  { id: 'sp3', order: 3, name: 'الأطفال', seats: 2, tags: ['MAJOR'] },
];

const DOCTORS: Doctor[] = [
  {
    id: 'd1',
    seq: 1,
    fullName: 'د. سارة أحمد',
    gpa: 90.12345,
    gender: 'أنثى',
    residence: 'كركوك',
    workplace: 'مستشفى كركوك التعليمي',
    notes: '',
    username: 'doc001',
    password: 'p1',
    preferences: ['sp1', 'sp2', 'sp3'],
  },
  {
    id: 'd2',
    seq: 2,
    fullName: 'د. محمد علي',
    gpa: 85.5,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'مستشفى آزادي',
    notes: '',
    username: 'doc002',
    password: 'p2',
    preferences: ['sp1', 'sp2', 'sp3'],
  },
  {
    id: 'd3',
    seq: 3,
    fullName: 'د. نور حسن',
    gpa: 78.25,
    gender: 'أنثى',
    residence: 'كركوك',
    workplace: 'قطاع كركوك الأول',
    notes: '',
    username: 'doc003',
    password: 'p3',
    preferences: [],
  },
];

test('buildDoctorPreferenceRows marks the exact matched preference rank for accepted doctors', () => {
  const allocation = runGlobalAllocation(SPECS, DOCTORS, {});

  // d2 gets choice #2 (sp2 الجراحة العامة) because d1 took sp1
  const d2Rows = buildDoctorPreferenceRows(DOCTORS[1], SPECS, allocation);
  assert.equal(d2Rows.length, 3);
  assert.equal(d2Rows[0].rank, 1);
  assert.equal(d2Rows[0].isMatched, false);
  assert.equal(d2Rows[1].rank, 2);
  assert.equal(d2Rows[1].specialtyName, 'الجراحة العامة');
  assert.equal(d2Rows[1].isMatched, true);
  assert.equal(d2Rows[2].isMatched, false);

  const clipText = formatDoctorPreferencesClipboardText(
    DOCTORS[1],
    2,
    d2Rows,
    allocation
  );
  assert.match(clipText, /د\. محمد علي/);
  assert.match(clipText, /2\. الجراحة العامة \[مقبول في هذه الرغبة\]/);
});

test('buildDoctorPreferenceRows and clipboard text handle unsubmitted doctors cleanly', () => {
  const allocation = runGlobalAllocation(SPECS, DOCTORS, {});
  const d3Rows = buildDoctorPreferenceRows(DOCTORS[2], SPECS, allocation);
  assert.equal(d3Rows.length, 0);

  const clipText = formatDoctorPreferencesClipboardText(
    DOCTORS[2],
    3,
    d3Rows,
    allocation
  );
  assert.match(clipText, /لم يقدّم رغباته بعد/);
  assert.match(clipText, /لا توجد رغبات مسجلة/);
});
