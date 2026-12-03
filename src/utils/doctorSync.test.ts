import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSystemState } from '../data/seedData';
import {
  findMissingSeedDoctors,
  mergeMissingSeedDoctors,
  normalizeDoctorNameForSync,
} from './doctorSync';

test('findMissingSeedDoctors detects ONLY حراء زياد ادريس حسين when existing 142 doctors are present', () => {
  const seed = createInitialSystemState();
  // Simulate live Firestore state that currently holds the original 142 doctors (`doc_001`..`doc_142`)
  // where `دنيا` had seq 121 (`doc_121`) and several doctors customized passwords and preferences.
  const existing142 = seed.doctors
    .filter((d) => d.id !== 'doc_143')
    .map((d) => {
      if (d.id === 'doc_001') {
        return {
          ...d,
          password: 'CUSTOM-USER-PASS',
          preferences: ['spec_01', 'spec_02', 'spec_03'],
        };
      }
      if (d.id === 'doc_121') {
        // Original seq 121 in live Firestore before 143rd doctor was added
        return { ...d, seq: 121 };
      }
      return { ...d };
    });

  assert.equal(existing142.length, 142);

  const missing = findMissingSeedDoctors(
    existing142,
    seed.doctors,
    (seedNum) => `KRK-TST${String(seedNum).padStart(3, '0')}`
  );

  assert.equal(missing.length, 1);
  assert.equal(missing[0].fullName, 'حراء زياد ادريس حسين');
  assert.equal(missing[0].gpa, 59.568);
  assert.equal(missing[0].gender, 'أنثى');
  assert.equal(missing[0].id, 'doc_143');
  assert.equal(missing[0].username, 'doc143');
  assert.match(missing[0].password, /^KRK-/);
  assert.ok(!existing142.some((d) => d.password === missing[0].password));
  assert.deepEqual(missing[0].preferences, []);

  // Ensure existing doctor #1 preferences & custom password were not touched
  const doc001 = existing142.find((d) => d.id === 'doc_001');
  assert.equal(doc001?.password, 'CUSTOM-USER-PASS');
  assert.deepEqual(doc001?.preferences, ['spec_01', 'spec_02', 'spec_03']);

  // Merging and re-running must be completely idempotent (returns 0 missing)
  const merged = mergeMissingSeedDoctors(existing142, seed.doctors);
  assert.equal(merged.added.length, 1);
  assert.equal(merged.doctors.length, 143);

  const secondPass = findMissingSeedDoctors(merged.doctors, seed.doctors);
  assert.equal(secondPass.length, 0);
});

test('findMissingSeedDoctors treats minor Arabic Alef/Taa-Marbuta variations as already present', () => {
  const seed = createInitialSystemState();
  const existing143WithVariant = seed.doctors.map((d) =>
    d.id === 'doc_143' ? { ...d, fullName: 'حراء زياد إدريس حسين  ' } : d
  );

  assert.equal(
    normalizeDoctorNameForSync('حراء زياد إدريس حسين'),
    normalizeDoctorNameForSync('حراء زياد ادريس حسين')
  );

  const missing = findMissingSeedDoctors(existing143WithVariant, seed.doctors);
  assert.equal(missing.length, 0);
});
