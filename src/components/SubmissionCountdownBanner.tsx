import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { SystemSettings } from '../types/allocation';
import {
  computeCountdownParts,
  formatDeadlineDisplayAr,
  sanitizeSubmissionDeadline,
  shouldShowCountdownBanner,
} from '../utils/submissionDeadline';

interface SubmissionCountdownBannerProps {
  settings: Pick<SystemSettings, 'submissionOpen' | 'isFinalized' | 'submissionDeadline'>;
  onDeadlineReached?: (deadlineIso: string) => void;
}

const pad2 = (n: number): string => String(Math.max(0, Math.floor(n))).padStart(2, '0');

/**
 * Sleek site-wide RTL countdown banner displayed at the top of the app whenever
 * submission is open and the admin has configured an automatic closing deadline.
 * Automatically notifies the app when the timer hits 00:00:00 so submission closes in Firestore.
 */
export const SubmissionCountdownBanner: React.FC<SubmissionCountdownBannerProps> = ({
  settings,
  onDeadlineReached,
}) => {
  const cleanDeadline = sanitizeSubmissionDeadline(settings.submissionDeadline);
  const visible = shouldShowCountdownBanner(settings);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const firedDeadlineRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible || !cleanDeadline) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visible, cleanDeadline]);

  const parts = computeCountdownParts(cleanDeadline, nowMs);

  useEffect(() => {
    if (!visible || !cleanDeadline) return;
    if (parts.isValid && parts.isExpired && firedDeadlineRef.current !== cleanDeadline) {
      firedDeadlineRef.current = cleanDeadline;
      onDeadlineReached?.(cleanDeadline);
    }
  }, [visible, cleanDeadline, parts.isValid, parts.isExpired, onDeadlineReached]);

  // Reset fired guard when admin schedules a different future deadline
  useEffect(() => {
    if (cleanDeadline !== firedDeadlineRef.current && !parts.isExpired) {
      firedDeadlineRef.current = null;
    }
  }, [cleanDeadline, parts.isExpired]);

  if (!visible || !cleanDeadline || !parts.isValid) return null;

  const isUrgent = parts.totalRemainingMs <= 60 * 60 * 1000; // <= 1 hour remaining

  const units = [
    { key: 'days', value: pad2(parts.days), label: 'يوم' },
    { key: 'hours', value: pad2(parts.hours), label: 'ساعة' },
    { key: 'minutes', value: pad2(parts.minutes), label: 'دقيقة' },
    { key: 'seconds', value: pad2(parts.seconds), label: 'ثانية' },
  ];

  return (
    <div
      role="status"
      aria-live="off"
      data-testid="submission-countdown-banner"
      className={`no-print border-b transition-colors ${
        isUrgent
          ? 'border-red-300 bg-red-50 text-red-950'
          : 'border-teal-200 bg-teal-950 text-white'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2.5 px-4 py-2.5 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2.5 text-center sm:text-right">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isUrgent
                ? 'bg-red-100 text-red-700'
                : 'bg-teal-800/90 text-teal-100'
            }`}
          >
            <Clock className="h-4 w-4" />
          </span>
          <div className="text-xs sm:text-sm">
            <span className="font-bold">
              {parts.isExpired
                ? 'انتهى الوقت المحدد — جارٍ إغلاق التقديم تلقائياً...'
                : 'الوقت المتبقي لإغلاق التقديم الإلكتروني تلقائياً'}
            </span>
            <span
              className={`mr-2 hidden md:inline text-[11px] font-medium ${
                isUrgent ? 'text-red-800' : 'text-teal-200'
              }`}
            >
              (موعد الإغلاق: {formatDeadlineDisplayAr(cleanDeadline)})
            </span>
          </div>
        </div>

        <div
          dir="ltr"
          data-testid="submission-countdown-digits"
          className="flex items-center gap-1.5 sm:gap-2 shrink-0"
        >
          {units.map((u) => (
            <div
              key={u.key}
              className={`flex min-w-[52px] sm:min-w-[58px] flex-col items-center justify-center rounded-lg border px-2 py-1 ${
                isUrgent
                  ? 'border-red-300 bg-white text-red-900'
                  : 'border-teal-700/80 bg-teal-900/90 text-white'
              }`}
            >
              <span className="font-mono-tabular text-sm sm:text-base font-bold leading-tight">
                {u.value}
              </span>
              <span
                className={`text-[10px] font-medium leading-tight ${
                  isUrgent ? 'text-red-700' : 'text-teal-200'
                }`}
              >
                {u.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
