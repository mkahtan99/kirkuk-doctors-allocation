import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SPECIALTIES } from '../data/seedData';
import { parseDoctorsFromJsonInput } from './importExport';

test('parses Arabic and English JSON doctor arrays accurately', () => {
  const raw = [
    {
      التسلسل: 1,
      'الاسم الكامل': 'د. علي حسين الجبوري',
      'المعدل التراكمي': 91.54,
      الجنس: 'ذكر',
      السكن: 'كركوك — تسعين',
      'محل الاشتغال': 'مستشفى كركوك التعليمي',
      الملاحظات: 'الأول على الدفعة',
      الرغبات: ['الباطنية', 'الأشعة التشخيصية'],
    },
    {
      seq: 2,
      fullName: 'د. نور صباح البياتي',
      gpa: 89.25,
      gender: 'female',
      residence: 'كركوك — القادسية',
      workplace: 'مستشفى آزادي التعليمي',
      preferences: ['spec_04', 'الجلدية'],
    },
  ];

  const parsed = parseDoctorsFromJsonInput(raw, INITIAL_SPECIALTIES);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].seq, 1);
  assert.equal(parsed[0].fullName, 'د. علي حسين الجبوري');
  assert.equal(parsed[0].gpa, 91.54);
  assert.equal(parsed[0].gender, 'ذكر');
  assert.deepEqual(parsed[0].preferences, ['spec_01', 'spec_15']);
  assert.ok(parsed[0].username.length > 0);
  assert.ok(parsed[0].password.startsWith('KRK-'));

  assert.equal(parsed[1].gender, 'أنثى');
  assert.deepEqual(parsed[1].preferences, ['spec_04', 'spec_05']);
});

test('parses Kirkuk rank field and preserves 5-decimal GPA precision', () => {
  const raw = [
    {
      rank: 29,
      fullName: 'على عباس احمد عبدالله',
      gpa: 73.31208,
      gender: 'ذكر',
      residence: 'كركوك',
      workplace: 'دائرة صحة كركوك',
      notes: '',
    },
  ];
  const parsed = parseDoctorsFromJsonInput(raw, INITIAL_SPECIALTIES);
  assert.equal(parsed[0].seq, 29);
  assert.equal(parsed[0].gpa, 73.31208);
});
