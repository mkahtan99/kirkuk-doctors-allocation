import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FlaskConical, X } from 'lucide-react';

interface TrialModePublicBannerProps {
  isTrialMode: boolean;
}

/**
 * Sleek, unobtrusive live trial mode indicator displayed to visitors and doctors
 * when the admin enables Live Trial Seats Mode. Can be minimized or dismissed locally
 * so it never obstructs reading or preference selection.
 */
export const TrialModePublicBanner: React.FC<TrialModePublicBannerProps> = ({
  isTrialMode,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  if (!isTrialMode || isDismissed) return null;

  if (isMinimized) {
    return (
      <div
        role="status"
        data-testid="trial-mode-public-banner"
        className="no-print border-b border-amber-200 bg-amber-50/90"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>وضع التوزيع التجريبي للمقاعد مُفعّل حالياً</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              <span>التفاصيل</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsDismissed(true)}
              aria-label="إخفاء تنبيه الوضع التجريبي"
              className="rounded p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      data-testid="trial-mode-public-banner"
      className="no-print border-b border-amber-300 bg-amber-50"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-200/80 text-amber-900">
            <FlaskConical className="h-3.5 w-3.5" />
          </span>
          <div>
            <span className="font-bold">تنبيه: يتم حالياً عرض توزيع تجريبي للمقاعد.</span>{' '}
            <span className="text-amber-900">
              أعداد المقاعد والنتائج الظاهرة قيد التجربة المباشرة من قِبل الإدارة وقد تعود لأصلها أو
              تُعتمد رسمياً بعد المراجعة.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-white"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            <span>تصغير</span>
          </button>
          <button
            type="button"
            onClick={() => setIsDismissed(true)}
            aria-label="إخفاء تنبيه الوضع التجريبي"
            className="rounded-md p-1 text-amber-800 hover:bg-amber-200/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
