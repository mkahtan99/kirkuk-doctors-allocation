import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSystemState } from '../data/seedData';
import { runGlobalAllocation } from '../engine/allocator';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from './doctorRanking';
import {
  buildCredentialsExcelRows,
  buildResultsExcelSheets,
} from './importExport';

test('buildDynamicRankMap places حراء (59.568) at rank 121 even when Firestore stored seq is 143', () => {
  const seed = createInitialSystemState();
  // Simulate live Firestore where existing 142 doctors kept seq 1..142
  // and حراء (doc_143) was appended with stored seq = 143
  const simulatedCloudDoctors = seed.doctors.map((d) => {
    if (d.id === 'doc_143') {
      return { ...d, seq: 143 };
    }
    const storedNum = Number(d.id.replace('doc_', ''));
    return { ...d, seq: storedNum };
  });

  const sorted = sortDoctorsByGpaDesc(simulatedCloudDoctors);
  const rankMap = buildDynamicRankMap(simulatedCloudDoctors);

  assert.equal(sorted.length, 143);
  assert.equal(rankMap.get('doc_120'), 120); // ريژين علي عبدالله امين (59.6262)
  assert.equal(rankMap.get('doc_143'), 121); // حراء زياد ادريس حسين (59.568)
  assert.equal(rankMap.get('doc_121'), 122); // دنيا احمد خالد عيسى (59.502)
  assert.equal(rankMap.get('doc_142'), 143); // لارا عبد الوهاب عمر محمد (51.09)

  assert.equal(sorted[119].fullName, 'ريژين علي عبدالله امين');
  assert.equal(sorted[120].fullName, 'حراء زياد ادريس حسين');
  assert.equal(sorted[121].fullName, 'دنيا احمد خالد عيسى');
  assert.equal(sorted[142].fullName, 'لارا عبد الوهاب عمر محمد');

  // Verify stored ID & password on doc_143 were never mutated
  assert.equal(sorted[120].id, 'doc_143');
  assert.ok(sorted[120].password.startsWith('KRK-'));
});

test('Excel credential and results exports sort descending by GPA and use dynamic 1..143 seq', () => {
  const seed = createInitialSystemState();
  const simulatedCloudDoctors = seed.doctors.map((d) =>
    d.id === 'doc_143'
      ? { ...d, seq: 143 }
      : { ...d, seq: Number(d.id.replace('doc_', '')) }
  );

  const credRows = buildCredentialsExcelRows(simulatedCloudDoctors);
  assert.equal(credRows.length, 143);
  assert.equal(credRows[119]['التسلسل'], 120);
  assert.equal(credRows[119]['الاسم الكامل'], 'ريژين علي عبدالله امين');
  assert.equal(credRows[120]['التسلسل'], 121);
  assert.equal(credRows[120]['الاسم الكامل'], 'حراء زياد ادريس حسين');
  assert.equal(credRows[120]['المعدل التراكمي'], 59.568);
  assert.equal(credRows[121]['التسلسل'], 122);
  assert.equal(credRows[121]['الاسم الكامل'], 'دنيا احمد خالد عيسى');
  assert.equal(credRows[142]['التسلسل'], 143);
  assert.equal(credRows[142]['الاسم الكامل'], 'لارا عبد الوهاب عمر محمد');

  const allocation = runGlobalAllocation(
    seed.specialties,
    simulatedCloudDoctors,
    seed.tieResolutions
  );
  const sheets = buildResultsExcelSheets(
    seed.specialties,
    simulatedCloudDoctors,
    allocation
  );
  assert.equal(sheets.detailedRows[120]['التسلسل'], 121);
  assert.equal(sheets.detailedRows[120]['الاسم الكامل'], 'حراء زياد ادريس حسين');
  assert.equal(sheets.waitlistRows[120]['التسلسل'], 121);
  assert.equal(sheets.waitlistRows[120]['الاسم الكامل'], 'حراء زياد ادريس حسين');
});
