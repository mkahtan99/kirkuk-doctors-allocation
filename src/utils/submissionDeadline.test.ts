import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_CLOSE_AUDIT_TITLE,
  buildAutoCloseAuditLogId,
  buildAutoCloseAuditSummary,
  buildDeadlineAuditSummary,
  computeCountdownParts,
  formatIsoToLocalDateTimeInput,
  isSubmissionEffectivelyOpen,
  parseLocalDateTimeInputToIso,
  sanitizeSubmissionDeadline,
  shouldShowCountdownBanner,
  shouldTriggerAutoClose,
} from './submissionDeadline';

test('sanitizeSubmissionDeadline validates ISO strings and rejects invalid values', () => {
  assert.equal(sanitizeSubmissionDeadline(null), null);
  assert.equal(sanitizeSubmissionDeadline(undefined), null);
  assert.equal(sanitizeSubmissionDeadline(''), null);
  assert.equal(sanitizeSubmissionDeadline('not-a-date'), null);
  assert.equal(
    sanitizeSubmissionDeadline('2026-12-20T18:30:00.000Z'),
    '2026-12-20T18:30:00.000Z'
  );
});

test('parseLocalDateTimeInputToIso rejects empty or past timestamps and accepts future timestamps', () => {
  const now = Date.parse('2026-12-10T12:00:00.000Z');
  const emptyRes = parseLocalDateTimeInputToIso('', now);
  assert.equal(emptyRes.valid, false);

  const pastRes = parseLocalDateTimeInputToIso('2026-12-09T10:00', now);
  assert.equal(pastRes.valid, false);

  const futureRes = parseLocalDateTimeInputToIso('2026-12-15T18:45', now);
  assert.equal(futureRes.valid, true);
  if (futureRes.valid) {
    assert.ok(Date.parse(futureRes.iso) > now);
    assert.equal(formatIsoToLocalDateTimeInput(futureRes.iso), '2026-12-15T18:45');
  }
});

test('computeCountdownParts accurately splits days, hours, minutes, seconds and expires at zero', () => {
  const deadline = '2026-12-15T12:00:00.000Z';
  const twoDaysThreeHoursFourMinFiveSecBefore =
    Date.parse(deadline) - (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000;

  const parts = computeCountdownParts(deadline, twoDaysThreeHoursFourMinFiveSecBefore);
  assert.equal(parts.isValid, true);
  assert.equal(parts.isExpired, false);
  assert.equal(parts.days, 2);
  assert.equal(parts.hours, 3);
  assert.equal(parts.minutes, 4);
  assert.equal(parts.seconds, 5);

  const atZero = computeCountdownParts(deadline, Date.parse(deadline));
  assert.equal(atZero.isValid, true);
  assert.equal(atZero.isExpired, true);
  assert.equal(atZero.days, 0);
  assert.equal(atZero.hours, 0);
  assert.equal(atZero.minutes, 0);
  assert.equal(atZero.seconds, 0);
});

test('shouldShowCountdownBanner, shouldTriggerAutoClose, and isSubmissionEffectivelyOpen enforce rules', () => {
  const deadline = '2026-12-15T12:00:00.000Z';
  const beforeMs = Date.parse(deadline) - 60_000;
  const afterMs = Date.parse(deadline) + 1_000;

  const openWithDeadline = {
    submissionOpen: true,
    isFinalized: false,
    submissionDeadline: deadline,
  };

  assert.equal(shouldShowCountdownBanner(openWithDeadline), true);
  assert.equal(shouldTriggerAutoClose(openWithDeadline, beforeMs), false);
  assert.equal(shouldTriggerAutoClose(openWithDeadline, afterMs), true);
  assert.equal(isSubmissionEffectivelyOpen(openWithDeadline, beforeMs), true);
  assert.equal(isSubmissionEffectivelyOpen(openWithDeadline, afterMs), false);

  // When closed or finalized, banner hides and auto-close does not re-trigger
  const closedSettings = {
    submissionOpen: false,
    isFinalized: false,
    submissionDeadline: deadline,
  };
  assert.equal(shouldShowCountdownBanner(closedSettings), false);
  assert.equal(shouldTriggerAutoClose(closedSettings, afterMs), false);
  assert.equal(isSubmissionEffectivelyOpen(closedSettings, beforeMs), false);

  const finalizedSettings = {
    submissionOpen: true,
    isFinalized: true,
    submissionDeadline: deadline,
  };
  assert.equal(shouldShowCountdownBanner(finalizedSettings), false);
  assert.equal(shouldTriggerAutoClose(finalizedSettings, afterMs), false);
});

test('auto-close audit helpers produce deterministic ID and exact Arabic title', () => {
  const deadline = '2026-12-15T12:00:00.000Z';
  assert.equal(buildAutoCloseAuditLogId(deadline), buildAutoCloseAuditLogId(deadline));
  assert.ok(buildAutoCloseAuditSummary(deadline).includes(AUTO_CLOSE_AUDIT_TITLE));
  assert.ok(buildDeadlineAuditSummary(deadline).includes('تحديد موعد الإغلاق التلقائي'));
  assert.ok(buildDeadlineAuditSummary(null).includes('إلغاء مؤقت الإغلاق التلقائي'));
});
