import test from 'node:test';
import assert from 'node:assert/strict';
import { AdminPermission, AdminSession } from '../types/allocation';
import { createMainAdminSession } from './adminRbac';
import {
  ADMIN_DASHBOARD_TABS,
  canAccessAdminTab,
  getAccessibleAdminTabs,
  resolveActiveAdminTab,
} from './adminTabs';

function makeSubSession(permissions: AdminPermission[]): AdminSession {
  return {
    kind: 'sub_admin',
    adminUserId: 'sub_1',
    username: 'sub1',
    displayName: 'مشرف تجريبي',
    roleTitle: 'عضو لجنة',
    permissions,
  };
}

test('main admin has access to all 5 organized tabs in exact order', () => {
  const main = createMainAdminSession();
  const tabs = getAccessibleAdminTabs(main);
  assert.equal(tabs.length, 5);
  assert.deepEqual(
    tabs.map((t) => t.id),
    ['overview', 'doctors', 'seats', 'settings', 'audit']
  );
  assert.deepEqual(
    ADMIN_DASHBOARD_TABS.map((t) => t.label),
    [
      'نظرة عامة والنتائج',
      'الأطباء وكلمات المرور',
      'المقاعد والوضع التجريبي',
      'الإعدادات والصلاحيات',
      'الرقابة والمسح',
    ]
  );
});

test('view_only sub-admin sees only overview tab and hides restricted tabs', () => {
  const session = makeSubSession(['view_only']);
  const tabs = getAccessibleAdminTabs(session);
  assert.deepEqual(
    tabs.map((t) => t.id),
    ['overview']
  );
  assert.equal(canAccessAdminTab(session, 'doctors'), false);
  assert.equal(canAccessAdminTab(session, 'seats'), false);
  assert.equal(canAccessAdminTab(session, 'settings'), false);
  assert.equal(canAccessAdminTab(session, 'audit'), false);
  assert.equal(resolveActiveAdminTab(session, 'audit'), 'overview');
});

test('sub-admin with only manage_seats opens seats tab automatically', () => {
  const session = makeSubSession(['manage_seats']);
  const tabs = getAccessibleAdminTabs(session);
  assert.deepEqual(
    tabs.map((t) => t.id),
    ['seats']
  );
  assert.equal(resolveActiveAdminTab(session, 'overview'), 'seats');
});

test('sub-admin with only manage_doctors opens doctors tab automatically', () => {
  const session = makeSubSession(['manage_doctors']);
  assert.deepEqual(
    getAccessibleAdminTabs(session).map((t) => t.id),
    ['doctors']
  );
  assert.equal(resolveActiveAdminTab(session, 'overview'), 'doctors');
});

test('sub-admin with only edit_min_preferences opens settings tab automatically', () => {
  const session = makeSubSession(['edit_min_preferences']);
  assert.deepEqual(
    getAccessibleAdminTabs(session).map((t) => t.id),
    ['settings']
  );
  assert.equal(resolveActiveAdminTab(session, 'overview'), 'settings');
});

test('sub-admin with only view_audit_logs opens audit tab automatically', () => {
  const session = makeSubSession(['view_audit_logs']);
  assert.deepEqual(
    getAccessibleAdminTabs(session).map((t) => t.id),
    ['audit']
  );
  assert.equal(resolveActiveAdminTab(session, 'overview'), 'audit');
});

test('sub-admin with resolve_ties and reset_system sees only seats and audit tabs', () => {
  const session = makeSubSession(['resolve_ties', 'reset_system']);
  assert.deepEqual(
    getAccessibleAdminTabs(session).map((t) => t.id),
    ['seats', 'audit']
  );
  assert.equal(resolveActiveAdminTab(session, 'doctors'), 'seats');
  assert.equal(resolveActiveAdminTab(session, 'audit'), 'audit');
});

test('null session has no accessible tabs', () => {
  assert.deepEqual(getAccessibleAdminTabs(null), []);
  assert.equal(canAccessAdminTab(null, 'overview'), false);
});
