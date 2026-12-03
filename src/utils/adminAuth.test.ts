import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMIN_PASSWORD,
  resolveAdminPasswordFromDoc,
  validateAdminPasswordChange,
} from './adminAuth';

test('falls back to temporary default admin password when missing in Firestore system doc', () => {
  assert.equal(resolveAdminPasswordFromDoc(undefined), DEFAULT_ADMIN_PASSWORD);
  assert.equal(resolveAdminPasswordFromDoc({}), DEFAULT_ADMIN_PASSWORD);
  assert.equal(
    resolveAdminPasswordFromDoc({ adminPassword: '   ', settings: { adminPassword: '' } }),
    DEFAULT_ADMIN_PASSWORD
  );
});

test('prefers top-level adminPassword in Firestore system doc and falls back to nested settings', () => {
  assert.equal(
    resolveAdminPasswordFromDoc({
      adminPassword: 'TopSecret99',
      settings: { adminPassword: 'OldValue' },
    }),
    'TopSecret99'
  );
  assert.equal(
    resolveAdminPasswordFromDoc({
      settings: { adminPassword: 'NestedSecret99' },
    }),
    'NestedSecret99'
  );
});

test('validates admin password change rules cleanly', () => {
  assert.equal(
    validateAdminPasswordChange({
      currentPassword: '',
      newPassword: 'newpass123',
      confirmPassword: 'newpass123',
    }).valid,
    false
  );
  assert.equal(
    validateAdminPasswordChange({
      currentPassword: 'admin',
      newPassword: '12345',
      confirmPassword: '12345',
    }).valid,
    false
  );
  assert.equal(
    validateAdminPasswordChange({
      currentPassword: 'admin',
      newPassword: 'Kirkuk2026',
      confirmPassword: 'Kirkuk2027',
    }).valid,
    false
  );
  assert.equal(
    validateAdminPasswordChange({
      currentPassword: 'admin',
      newPassword: 'admin1',
      confirmPassword: 'admin1',
    }).valid,
    true
  );
});
