import test from 'node:test';
import assert from 'node:assert/strict';
import { Specialty } from '../types/allocation';
import {
  APPROVED_SEAT_PLAN,
  planApprovedSeatUpdate,
} from './approvedSeatPlan';

const LEGACY_32_SPECS: Specialty[] = [
  { id: 'spec_01', order: 1, name: 'الباطنية', seats: 14, tags: ['MAJOR'] },
  { id: 'spec_02', order: 2, name: 'الجراحة العامة', seats: 10, tags: ['MAJOR'] },
  { id: 'spec_03', order: 3, name: 'الأطفال', seats: 14, tags: ['MAJOR'] },
  { id: 'spec_04', order: 4, name: 'النسائية والتوليد', seats: 18, tags: ['MAJOR', 'حافز'] },
  { id: 'spec_05', order: 5, name: 'الجلدية', seats: 1, tags: ['MINOR'] },
  { id: 'spec_06', order: 6, name: 'العيون', seats: 2, tags: ['MINOR'] },
  { id: 'spec_07', order: 7, name: 'الأنف والأذن والحنجرة', seats: 2, tags: ['MINOR'] },
  { id: 'spec_08', order: 8, name: 'الجراحة التجميلية', seats: 6, tags: ['MINOR'] },
  { id: 'spec_09', order: 9, name: 'البولية', seats: 9, tags: ['MINOR'] },
  { id: 'spec_10', order: 10, name: 'الجملة العصبية', seats: 0, tags: ['MINOR'] },
  { id: 'spec_11', order: 11, name: 'المفاصل', seats: 6, tags: ['MINOR'] },
  { id: 'spec_12', order: 12, name: 'الطب الطبيعي والتأهيل', seats: 0, tags: ['MINOR'] },
  { id: 'spec_13', order: 13, name: 'الصدرية والتنفسية', seats: 3, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_14', order: 14, name: 'الكلية للبالغين', seats: 3, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_15', order: 15, name: 'الأشعة التشخيصية', seats: 10, tags: ['MINOR'] },
  { id: 'spec_16', order: 16, name: 'الإيكو', seats: 6, tags: ['MINOR'] },
  { id: 'spec_17', order: 17, name: 'النسيج المرضي', seats: 5, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_18', order: 18, name: 'فسلجة الأعصاب', seats: 4, tags: ['MINOR'] },
  { id: 'spec_19', order: 19, name: 'أمراض الدم السريري', seats: 3, tags: ['MINOR'] },
  { id: 'spec_20', order: 20, name: 'الكسور', seats: 8, tags: ['MAJOR'] },
  { id: 'spec_21', order: 21, name: 'السمع والتخاطب', seats: 2, tags: ['MINOR'] },
  { id: 'spec_22', order: 22, name: 'التخدير', seats: 2, tags: ['MAJOR', 'شحيح', 'حافز'] },
  { id: 'spec_23', order: 23, name: 'طب الأسرة', seats: 3, tags: ['MAJOR', 'محفظة'] },
  { id: 'spec_24', order: 24, name: 'طب الطوارئ', seats: 1, tags: ['MAJOR', 'شحيح', 'حافز'] },
  { id: 'spec_25', order: 25, name: 'الطب النفسي', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_26', order: 26, name: 'الطب العدلي', seats: 0, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_27', order: 27, name: 'الطب النووي', seats: 0, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_28', order: 28, name: 'العلاج الإشعاعي', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_29', order: 29, name: 'الأورام', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_30', order: 30, name: 'جراحة القلب والصدر والأوعية الدموية', seats: 2, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_31', order: 31, name: 'جراحة الأطفال', seats: 1, tags: ['MINOR', 'شحيح'] },
  { id: 'spec_32', order: 32, name: 'جراحة الجملة العصبية', seats: 2, tags: ['MINOR', 'شحيح'] },
];

test('APPROVED_SEAT_PLAN has 27 specialties totaling exactly 142 seats', () => {
  assert.equal(APPROVED_SEAT_PLAN.length, 27);
  const sum = APPROVED_SEAT_PLAN.reduce((acc, s) => acc + s.seats, 0);
  assert.equal(sum, 142);
});

test('planApprovedSeatUpdate matches 25 legacy specialties, adds 2 new, zeroes 7 legacy, and totals 142 seats without duplicates', () => {
  const plan = planApprovedSeatUpdate(LEGACY_32_SPECS, 'spec_test');
  assert.equal(plan.toUpdate.length, 25);
  assert.equal(plan.toAdd.length, 2);
  assert.equal(plan.toZero.length, 7);
  assert.equal(plan.nextSpecialties.length, 34);
  assert.equal(plan.totalSeats, 142);

  // Verify the 2 new ones are pediatric & adult hematology
  assert.deepEqual(
    plan.toAdd.map((s) => ({ name: s.name, seats: s.seats })),
    [
      { name: 'أمراض دم أطفال', seats: 1 },
      { name: 'أمراض دم بالغين', seats: 3 },
    ]
  );

  // Verify legacy specialties outside the 27 plan are zeroed out (never deleted)
  const zeroedIds = plan.toZero.map((z) => z.id).sort();
  assert.deepEqual(zeroedIds, [
    'spec_12',
    'spec_19',
    'spec_21',
    'spec_23',
    'spec_26',
    'spec_27',
    'spec_28',
  ]);
  for (const zId of zeroedIds) {
    const spec = plan.nextSpecialties.find((s) => s.id === zId);
    assert.ok(spec);
    assert.equal(spec.seats, 0);
  }
});
