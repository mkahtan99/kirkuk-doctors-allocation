import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSystemState } from '../data/seedData';
import { AuditLogEntry } from '../types/allocation';
import {
  applyDangerResetToState,
  buildDangerResetAuditSummary,
  clearDoctorsPreferencesOnly,
  CONFIRM_WIPE_PHRASE,
  isConfirmPhraseMatch,
  resetAllocationSettingsPreservingPassword,
} from './dangerZone';

function makeDummyLog(actionType: AuditLogEntry['actionType'], summary: string): AuditLogEntry {
  return {
    id: 'log_test_1',
    timestamp: '2026-12-03T12:00:00.000Z',
    actorRole: 'admin',
    actorName: 'المشرف العام',
    actionType,
    summary,
  };
}

test('isConfirmPhraseMatch accepts exact phrase and normalized whitespace only', () => {
  assert.equal(isConfirmPhraseMatch(CONFIRM_WIPE_PHRASE), true);
  assert.equal(isConfirmPhraseMatch('  تأكيد   المسح  '), true);
  assert.equal(isConfirmPhraseMatch('تأكيد'), false);
  assert.equal(isConfirmPhraseMatch('admin'), false);
  assert.equal(isConfirmPhraseMatch(''), false);
});

test('clearDoctorsPreferencesOnly resets preferences while preserving all 142 doctors metadata', () => {
  const base = createInitialSystemState();
  base.doctors[0].preferences = ['spec_01', 'spec_02'];
  base.doctors[5].preferences = ['spec_03', 'spec_04', 'spec_05'];

  const cleared = clearDoctorsPreferencesOnly(base.doctors);

  assert.equal(cleared.length, 143);
  assert.equal(cleared[0].preferences.length, 0);
  assert.equal(cleared[5].preferences.length, 0);
  assert.equal(cleared[0].fullName, base.doctors[0].fullName);
  assert.equal(cleared[0].gpa, base.doctors[0].gpa);
  assert.equal(cleared[0].password, base.doctors[0].password);
  assert.equal(cleared[0].username, base.doctors[0].username);
  // Does not mutate original objects
  assert.deepEqual(base.doctors[0].preferences, ['spec_01', 'spec_02']);
});

test('resetAllocationSettingsPreservingPassword opens submission, unfinalizes, and preserves custom adminPassword', () => {
  const next = resetAllocationSettingsPreservingPassword({
    submissionOpen: false,
    isFinalized: true,
    showTagsPublicly: false,
    adminPassword: 'StrongCustomAdminPassword!2026',
    finalizedAt: '2026-12-01T10:00:00.000Z',
  });

  assert.equal(next.submissionOpen, true);
  assert.equal(next.isFinalized, false);
  assert.equal(next.finalizedAt, null);
  assert.equal(next.adminPassword, 'StrongCustomAdminPassword!2026');
  assert.equal(next.showTagsPublicly, false);
});

test('applyDangerResetToState handles clear_preferences without touching settings or tieResolutions', () => {
  const state = createInitialSystemState();
  state.doctors[0].preferences = ['spec_01'];
  state.settings.submissionOpen = false;
  state.settings.adminPassword = 'MyCustomPassword';
  state.tieResolutions = { '80.0000__spec_01': ['doc_001', 'doc_002'] };

  const log = makeDummyLog(
    'PREFERENCES_CLEARED',
    buildDangerResetAuditSummary('clear_preferences', 143, 32, '2026-12-03T12:00:00.000Z')
  );
  const next = applyDangerResetToState(state, 'clear_preferences', log);

  assert.equal(next.doctors.length, 143);
  assert.equal(next.doctors[0].preferences.length, 0);
  assert.equal(next.settings.submissionOpen, false);
  assert.equal(next.settings.adminPassword, 'MyCustomPassword');
  assert.deepEqual(next.tieResolutions, { '80.0000__spec_01': ['doc_001', 'doc_002'] });
  assert.equal(next.auditLogs[0].actionType, 'PREFERENCES_CLEARED');
});

test('applyDangerResetToState handles reset_settings without clearing doctor preferences or adminPassword', () => {
  const state = createInitialSystemState();
  state.doctors[1].preferences = ['spec_04', 'spec_05'];
  state.settings.submissionOpen = false;
  state.settings.isFinalized = true;
  state.settings.finalizedAt = '2026-12-01T10:00:00.000Z';
  state.settings.adminPassword = 'KeepThisPassword99';
  state.tieResolutions = { '80.0000__spec_01': ['doc_001', 'doc_002'] };

  const log = makeDummyLog(
    'SETTINGS_RESET',
    buildDangerResetAuditSummary('reset_settings', 143, 32, '2026-12-03T12:00:00.000Z')
  );
  const next = applyDangerResetToState(state, 'reset_settings', log);

  assert.deepEqual(next.doctors[1].preferences, ['spec_04', 'spec_05']);
  assert.equal(next.settings.submissionOpen, true);
  assert.equal(next.settings.isFinalized, false);
  assert.equal(next.settings.finalizedAt, null);
  assert.equal(next.settings.adminPassword, 'KeepThisPassword99');
  assert.deepEqual(next.tieResolutions, {});
  assert.equal(next.auditLogs[0].actionType, 'SETTINGS_RESET');
});

test('applyDangerResetToState handles full_cycle_reset cleanly while keeping 143 doctors, 32 specialties, and adminPassword', () => {
  const state = createInitialSystemState();
  state.doctors[0].preferences = ['spec_01'];
  state.doctors[2].preferences = ['spec_02'];
  state.settings.submissionOpen = false;
  state.settings.isFinalized = true;
  state.settings.finalizedAt = '2026-12-01T10:00:00.000Z';
  state.settings.adminPassword = 'CyclePassword2026';
  state.tieResolutions = { '80.0000__spec_01': ['doc_001', 'doc_002'] };

  const log = makeDummyLog(
    'FULL_CYCLE_RESET',
    buildDangerResetAuditSummary('full_cycle_reset', 143, 32, '2026-12-03T12:00:00.000Z')
  );
  const next = applyDangerResetToState(state, 'full_cycle_reset', log);

  assert.equal(next.doctors.length, 143);
  assert.equal(next.specialties.length, state.specialties.length);
  assert.equal(next.doctors.every((d) => d.preferences.length === 0), true);
  assert.equal(next.doctors[0].fullName, state.doctors[0].fullName);
  assert.equal(next.doctors[0].gpa, state.doctors[0].gpa);
  assert.equal(next.doctors[0].password, state.doctors[0].password);
  assert.equal(next.settings.submissionOpen, true);
  assert.equal(next.settings.isFinalized, false);
  assert.equal(next.settings.finalizedAt, null);
  assert.equal(next.settings.adminPassword, 'CyclePassword2026');
  assert.deepEqual(next.tieResolutions, {});
  assert.equal(next.auditLogs[0].actionType, 'FULL_CYCLE_RESET');
});
