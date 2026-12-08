import test from 'node:test';
import assert from 'node:assert/strict';
import { AdminUser } from '../types/allocation';
import {
  ADMIN_PERMISSION_META,
  ADMIN_ROLE_PRESETS,
  ALL_ADMIN_PERMISSIONS,
  authenticateSubAdminCredentials,
  createMainAdminSession,
  formatAdminActorName,
  hasAdminPermission,
  isMainAdminSession,
  syncAdminSessionWithUsers,
  validateAdminUserDraft,
} from './adminRbac';

const SAMPLE_USERS: AdminUser[] = [
  {
    id: 'adm_1',
    fullName: 'د. علي حسين',
    roleTitle: 'عضو لجنة التوزيع',
    username: 'ali_committee',
    password: 'PASS-1234',
    isActive: true,
    permissions: ['view_only', 'manage_seats', 'resolve_ties'],
    createdAt: '2026-12-05T00:00:00.000Z',
    updatedAt: '2026-12-05T00:00:00.000Z',
  },
  {
    id: 'adm_2',
    fullName: 'د. زينب كريم',
    roleTitle: 'مشرف مراجعة',
    username: 'zainab_view',
    password: 'PASS-5678',
    isActive: false,
    permissions: ['view_only'],
    createdAt: '2026-12-05T00:00:00.000Z',
    updatedAt: '2026-12-05T00:00:00.000Z',
  },
];

test('main admin session holds all 10 permissions including edit_min_preferences, view_doctor_preferences, reset_system, and manage_admins', () => {
  const mainSession = createMainAdminSession();
  assert.equal(isMainAdminSession(mainSession), true);
  assert.equal(ADMIN_PERMISSION_META.length, 10);
  assert.equal(ALL_ADMIN_PERMISSIONS.length, 10);
  for (const perm of ALL_ADMIN_PERMISSIONS) {
    assert.equal(hasAdminPermission(mainSession, perm), true);
  }
  assert.equal(hasAdminPermission(mainSession, 'edit_min_preferences'), true);
  assert.equal(hasAdminPermission(mainSession, 'view_doctor_preferences'), true);
  assert.equal(formatAdminActorName(mainSession), 'المدير الرئيسي');
});

test('sub-admin authentication checks active status, password, and preserves exact permissions', () => {
  const okRes = authenticateSubAdminCredentials(SAMPLE_USERS, 'ALI_COMMITTEE', 'PASS-1234');
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(isMainAdminSession(okRes.session), false);
    assert.equal(hasAdminPermission(okRes.session, 'manage_seats'), true);
    assert.equal(hasAdminPermission(okRes.session, 'resolve_ties'), true);
    assert.equal(hasAdminPermission(okRes.session, 'manage_doctors'), false);
    assert.equal(hasAdminPermission(okRes.session, 'edit_min_preferences'), false);
    assert.equal(hasAdminPermission(okRes.session, 'view_doctor_preferences'), false);
    assert.equal(hasAdminPermission(okRes.session, 'reset_system'), false);
    assert.equal(hasAdminPermission(okRes.session, 'manage_admins'), false);
    assert.equal(
      formatAdminActorName(okRes.session),
      'د. علي حسين (عضو لجنة التوزيع)'
    );
  }

  const disabledRes = authenticateSubAdminCredentials(SAMPLE_USERS, 'zainab_view', 'PASS-5678');
  assert.equal(disabledRes.ok, false);
  if (!disabledRes.ok) {
    assert.match(disabledRes.error, /موقوف/);
  }

  const wrongRes = authenticateSubAdminCredentials(SAMPLE_USERS, 'ali_committee', 'WRONG');
  assert.equal(wrongRes.ok, false);
});

test('validateAdminUserDraft prevents reserved or duplicate usernames and requires permissions', () => {
  const reserved = validateAdminUserDraft(
    {
      fullName: 'مستخدم اختبار',
      roleTitle: 'مشرف',
      username: 'admin',
      password: 'password123',
      isActive: true,
      permissions: ['view_only'],
    },
    SAMPLE_USERS
  );
  assert.equal(reserved.valid, false);

  const duplicate = validateAdminUserDraft(
    {
      fullName: 'مستخدم اختبار',
      roleTitle: 'مشرف',
      username: 'ali_committee',
      password: 'password123',
      isActive: true,
      permissions: ['view_only'],
    },
    SAMPLE_USERS
  );
  assert.equal(duplicate.valid, false);

  const validEditSelf = validateAdminUserDraft(
    {
      fullName: 'د. علي حسين',
      roleTitle: 'رئيس لجنة فرعية',
      username: 'ali_committee',
      password: 'PASS-1234',
      isActive: true,
      permissions: ADMIN_ROLE_PRESETS[2].permissions,
    },
    SAMPLE_USERS,
    'adm_1'
  );
  assert.equal(validEditSelf.valid, true);
});

test('syncAdminSessionWithUsers logs out disabled/deleted sub-admin and updates changed permissions live', () => {
  const auth = authenticateSubAdminCredentials(SAMPLE_USERS, 'ali_committee', 'PASS-1234');
  assert.equal(auth.ok, true);
  if (!auth.ok) return;

  const updatedUsers = SAMPLE_USERS.map((u) =>
    u.id === 'adm_1'
      ? { ...u, permissions: ['view_only', 'manage_doctors'] as AdminUser['permissions'] }
      : u
  );
  const refreshed = syncAdminSessionWithUsers(auth.session, updatedUsers);
  assert.ok(refreshed.session);
  assert.equal(hasAdminPermission(refreshed.session, 'manage_doctors'), true);
  assert.equal(hasAdminPermission(refreshed.session, 'manage_seats'), false);

  const deactivatedUsers = SAMPLE_USERS.map((u) =>
    u.id === 'adm_1' ? { ...u, isActive: false } : u
  );
  const kicked = syncAdminSessionWithUsers(auth.session, deactivatedUsers);
  assert.equal(kicked.session, null);
  assert.ok(kicked.notice);
});
