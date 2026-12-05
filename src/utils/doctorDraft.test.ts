import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePreferencesEqual,
  getDoctorDraftStorageKey,
  reconcileDoctorPreferencesOnLogin,
} from './doctorDraft';

test('getDoctorDraftStorageKey prepends prefix with doctor id', () => {
  assert.equal(getDoctorDraftStorageKey('doc005'), 'draft_prefs_doc005');
  assert.equal(getDoctorDraftStorageKey('doc_143'), 'draft_prefs_doc_143');
});

test('arePreferencesEqual handles same order, different order, and lengths', () => {
  assert.equal(arePreferencesEqual(['sp1', 'sp2', 'sp3'], ['sp1', 'sp2', 'sp3']), true);
  assert.equal(arePreferencesEqual(['sp1', 'sp2'], ['sp2', 'sp1']), false);
  assert.equal(arePreferencesEqual(['sp1', 'sp2'], ['sp1']), false);
  assert.equal(arePreferencesEqual([], []), true);
});

test('reconcileDoctorPreferencesOnLogin restores uncommitted draft when differing from saved', () => {
  const saved = ['sp1', 'sp2'];
  const draft = ['sp1', 'sp2', 'sp3', 'sp4', 'sp5'];

  const res = reconcileDoctorPreferencesOnLogin(saved, draft);
  assert.equal(res.isRestoredFromDraft, true);
  assert.deepEqual(res.preferences, ['sp1', 'sp2', 'sp3', 'sp4', 'sp5']);
});

test('reconcileDoctorPreferencesOnLogin does not restore if draft is empty, null, or identical to saved', () => {
  const saved = ['sp1', 'sp2', 'sp3'];

  // Identical
  const res1 = reconcileDoctorPreferencesOnLogin(saved, ['sp1', 'sp2', 'sp3']);
  assert.equal(res1.isRestoredFromDraft, false);
  assert.deepEqual(res1.preferences, saved);

  // Null
  const res2 = reconcileDoctorPreferencesOnLogin(saved, null);
  assert.equal(res2.isRestoredFromDraft, false);
  assert.deepEqual(res2.preferences, saved);

  // Empty array
  const res3 = reconcileDoctorPreferencesOnLogin(saved, []);
  assert.equal(res3.isRestoredFromDraft, false);
  assert.deepEqual(res3.preferences, saved);
});
