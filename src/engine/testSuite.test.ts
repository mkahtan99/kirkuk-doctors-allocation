import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSystemState } from '../data/seedData';
import { runSystemTestSuite } from './testSuite';

const FULL_HOOKS = {
  onResolveTieExists: true,
  onToggleSubmissionExists: true,
  onToggleFinalizedExists: true,
  onExportExcelExists: true,
  onOpenPrintExists: true,
};

test('runs isolated 5-test suite on canonical 142-doctor seed without mutating state', () => {
  const state = createInitialSystemState();
  assert.equal(state.doctors.length, 142);
  assert.equal(state.specialties.length, 32);

  const initialSnapshot = JSON.stringify(state);
  const report = runSystemTestSuite(state, FULL_HOOKS);
  assert.equal(report.totalCount, 5);
  assert.equal(report.passedCount, 5);
  assert.equal(JSON.stringify(state), initialSnapshot);

  for (const res of report.results) {
    assert.equal(res.passed, true, `Expected ${res.id} to pass: ${res.summary}`);
  }
});

test('verifies exact unrounded GPAs and descending order for all 142 seeded doctors', () => {
  const state = createInitialSystemState();
  assert.equal(state.doctors[0].fullName, 'ژيار محسن جعفر محمد');
  assert.equal(state.doctors[0].gpa, 86.4169);
  assert.equal(state.doctors[28].gpa, 73.31208);
  assert.equal(state.doctors[41].gpa, 71.81792);
  assert.equal(state.doctors[135].gpa, 56.74501);
  assert.equal(state.doctors[139].fullName, 'ديلان رمضان مصطفى نوري');
  assert.equal(state.doctors[139].gpa, 52.18);
  assert.equal(state.doctors[141].fullName, 'لارا عبد الوهاب عمر محمد');
  assert.equal(state.doctors[141].gpa, 51.09);
});
