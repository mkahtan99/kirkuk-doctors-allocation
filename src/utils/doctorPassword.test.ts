import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDoctorPasswordAuditSummary,
  MIN_DOCTOR_PASSWORD_LENGTH,
  validateDoctorPasswordChange,
} from './doctorPassword';

test('validateDoctorPasswordChange rejects empty fields, wrong current password, short password, mismatch, and unchanged password', () => {
  assert.equal(MIN_DOCTOR_PASSWORD_LENGTH, 6);

  // Empty fields
  const emptyRes = validateDoctorPasswordChange({
    currentPassword: '',
    newPassword: 'NewPass123',
    confirmPassword: 'NewPass123',
    storedPassword: 'KRK-123456',
  });
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.error?.includes('تعبئة'));

  // Wrong current password
  const wrongCurrent = validateDoctorPasswordChange({
    currentPassword: 'WRONG-PASS',
    newPassword: 'NewPass123',
    confirmPassword: 'NewPass123',
    storedPassword: 'KRK-123456',
  });
  assert.equal(wrongCurrent.valid, false);
  assert.ok(wrongCurrent.error?.includes('الحالية غير صحيحة'));

  // Short new password (< 6)
  const shortRes = validateDoctorPasswordChange({
    currentPassword: 'KRK-123456',
    newPassword: '12345',
    confirmPassword: '12345',
    storedPassword: 'KRK-123456',
  });
  assert.equal(shortRes.valid, false);
  assert.ok(shortRes.error?.includes('6'));

  // Confirmation mismatch
  const mismatchRes = validateDoctorPasswordChange({
    currentPassword: 'KRK-123456',
    newPassword: 'NewPass123',
    confirmPassword: 'NewPass456',
    storedPassword: 'KRK-123456',
  });
  assert.equal(mismatchRes.valid, false);
  assert.ok(mismatchRes.error?.includes('متطابقتين'));

  // Same as current
  const sameRes = validateDoctorPasswordChange({
    currentPassword: 'KRK-123456',
    newPassword: 'KRK-123456',
    confirmPassword: 'KRK-123456',
    storedPassword: 'KRK-123456',
  });
  assert.equal(sameRes.valid, false);
  assert.ok(sameRes.error?.includes('تختلف'));

  // Valid
  const okRes = validateDoctorPasswordChange({
    currentPassword: 'KRK-123456',
    newPassword: 'MyNewPassword99',
    confirmPassword: 'MyNewPassword99',
    storedPassword: 'KRK-123456',
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.error, undefined);
});

test('buildDoctorPasswordAuditSummary includes doctor name and excludes any password secrets', () => {
  const summary = buildDoctorPasswordAuditSummary('د. أحمد علي');
  assert.ok(summary.includes('د. أحمد علي'));
  assert.ok(summary.includes('تغيير كلمة المرور'));
  assert.ok(!summary.includes('KRK-'));
});
