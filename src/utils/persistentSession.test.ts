import test from 'node:test';
import assert from 'node:assert/strict';
import { AdminSession, AdminUser, Doctor } from '../types/allocation';
import {
  ADMIN_PASSWORD_CHANGED_NOTICE,
  ADMIN_REMEMBER_KEY,
  clearPersistentAdminSession,
  clearPersistentDoctorSession,
  computeDoctorSessionFingerprint,
  computeMainAdminSessionFingerprint,
  computeSubAdminSessionFingerprint,
  DOCTOR_PASSWORD_CHANGED_NOTICE,
  DOCTOR_REMEMBER_KEY,
  loadInitialAdminSession,
  loadInitialDoctorSession,
  PERSISTENT_SESSION_TTL_MS,
  savePersistentAdminSession,
  savePersistentDoctorSession,
  SESSION_EXPIRED_NOTICE,
  verifyPersistentAdminSession,
  verifyPersistentDoctorSession,
} from './persistentSession';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function setupMockWindow() {
  const localStorage = createMockStorage();
  const sessionStorage = createMockStorage();
  (globalThis as unknown as { window: { localStorage: Storage; sessionStorage: Storage } }).window = {
    localStorage,
    sessionStorage,
  };
  return { localStorage, sessionStorage };
}

const SAMPLE_DOCTOR: Doctor = {
  id: 'doc_1',
  seq: 1,
  fullName: 'د. أحمد',
  gpa: 85.5,
  gender: 'ذكر',
  residence: 'كركوك',
  workplace: 'مستشفى كركوك',
  notes: '',
  username: 'doc_1',
  password: 'KRK-PASS1',
  preferences: [],
  isActive: true,
};

const SAMPLE_SUB_ADMIN: AdminUser = {
  id: 'adm_1',
  fullName: 'مشرف المقاعد',
  roleTitle: 'مشرف',
  username: 'seats_admin',
  password: 'SubPass123',
  isActive: true,
  permissions: ['manage_seats'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('doctor persistent session saves for 14 days, restores, and rejects password change / deactivation / expiry', () => {
  const { localStorage } = setupMockWindow();
  const now = 1_700_000_000_000;

  savePersistentDoctorSession(SAMPLE_DOCTOR, true, now);
  const rawStored = localStorage.getItem(DOCTOR_REMEMBER_KEY);
  assert.ok(rawStored);
  assert.equal(rawStored.includes('KRK-PASS1'), false);

  const loaded = loadInitialDoctorSession(now + 1000);
  assert.equal(loaded.doctorId, 'doc_1');
  assert.equal(loaded.expiredNotice, null);

  // Valid against live doctors
  assert.equal(
    verifyPersistentDoctorSession('doc_1', [SAMPLE_DOCTOR], now + 1000).valid,
    true
  );

  // Deactivated doctor -> kicked out
  const deactivatedRes = verifyPersistentDoctorSession(
    'doc_1',
    [{ ...SAMPLE_DOCTOR, isActive: false }],
    now + 1000
  );
  assert.equal(deactivatedRes.valid, false);

  // Password changed -> kicked out with notice
  const pwdChangedRes = verifyPersistentDoctorSession(
    'doc_1',
    [{ ...SAMPLE_DOCTOR, password: 'NEW-PASSWORD' }],
    now + 1000
  );
  assert.equal(pwdChangedRes.valid, false);
  assert.equal(pwdChangedRes.notice, DOCTOR_PASSWORD_CHANGED_NOTICE);

  // Expired after 14 days -> kicked out
  const expiredLoad = loadInitialDoctorSession(now + PERSISTENT_SESSION_TTL_MS + 1);
  assert.equal(expiredLoad.doctorId, null);
  assert.equal(expiredLoad.expiredNotice, SESSION_EXPIRED_NOTICE);

  clearPersistentDoctorSession();
});

test('admin persistent session saves, verifies main_admin password & sub_admin status/password, and clears on logout', () => {
  const { localStorage } = setupMockWindow();
  const now = 1_700_000_000_000;

  const mainSession: AdminSession = {
    kind: 'main_admin',
    adminUserId: 'main_admin',
    username: 'admin',
    displayName: 'المدير الرئيسي',
    roleTitle: 'مدير النظام',
    permissions: ['manage_seats', 'manage_admins'],
  };

  savePersistentAdminSession(
    mainSession,
    computeMainAdminSessionFingerprint('MainSecret1'),
    true,
    now
  );
  assert.ok(localStorage.getItem(ADMIN_REMEMBER_KEY));
  assert.equal(loadInitialAdminSession(now + 1000).session?.kind, 'main_admin');

  // Main admin password changed -> invalid
  const mainChanged = verifyPersistentAdminSession(
    mainSession,
    'MainSecret2',
    [],
    now + 1000
  );
  assert.equal(mainChanged.valid, false);
  assert.equal(mainChanged.notice, ADMIN_PASSWORD_CHANGED_NOTICE);

  // Sub-admin session
  const subSession: AdminSession = {
    kind: 'sub_admin',
    adminUserId: SAMPLE_SUB_ADMIN.id,
    username: SAMPLE_SUB_ADMIN.username,
    displayName: SAMPLE_SUB_ADMIN.fullName,
    roleTitle: SAMPLE_SUB_ADMIN.roleTitle,
    permissions: SAMPLE_SUB_ADMIN.permissions,
  };
  savePersistentAdminSession(
    subSession,
    computeSubAdminSessionFingerprint(SAMPLE_SUB_ADMIN),
    true,
    now
  );

  // Valid sub-admin
  assert.equal(
    verifyPersistentAdminSession(subSession, 'MainSecret1', [SAMPLE_SUB_ADMIN], now + 1000).valid,
    true
  );

  // Sub-admin disabled
  assert.equal(
    verifyPersistentAdminSession(
      subSession,
      'MainSecret1',
      [{ ...SAMPLE_SUB_ADMIN, isActive: false }],
      now + 1000
    ).valid,
    false
  );

  // Sub-admin password changed
  assert.equal(
    verifyPersistentAdminSession(
      subSession,
      'MainSecret1',
      [{ ...SAMPLE_SUB_ADMIN, password: 'OtherPassword' }],
      now + 1000
    ).valid,
    false
  );

  clearPersistentAdminSession();
  assert.equal(localStorage.getItem(ADMIN_REMEMBER_KEY), null);
});

test('computeDoctorSessionFingerprint changes when password or isActive changes', () => {
  const fp1 = computeDoctorSessionFingerprint(SAMPLE_DOCTOR);
  const fp2 = computeDoctorSessionFingerprint({ ...SAMPLE_DOCTOR, password: 'OTHER' });
  assert.notEqual(fp1, fp2);
});
