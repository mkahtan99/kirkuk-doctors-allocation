import React from 'react';
import { Printer } from 'lucide-react';

export type AppSection = 'public' | 'doctor' | 'admin';

interface TopNavProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onOpenPrint: () => void;
  pendingConflictsCount: number;
  cloudStatus: 'connected' | 'disconnected';
  cloudStatusDetail?: string;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeSection,
  onNavigate,
  onOpenPrint,
  pendingConflictsCount,
  cloudStatus,
  cloudStatusDetail,
}) => {
  const statusLabel =
    cloudStatus === 'connected' ? 'متصل بقاعدة البيانات 🟢' : 'غير متصل 🔴';

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('public')}
          className="flex items-center gap-2 text-right whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700 rounded-md"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-teal-700 text-white"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current">
              <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5V3z" />
            </svg>
          </span>
          <span className="font-display text-sm font-bold text-slate-900 sm:text-lg whitespace-nowrap shrink-0">
            دائرة صحة كركوك
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="flex items-center gap-3 sm:gap-7"
        >
          <button
            type="button"
            onClick={() => onNavigate('public')}
            className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-teal-700 ${
              activeSection === 'public'
                ? 'text-teal-700 font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            النتائج الحية
            {activeSection === 'public' && (
              <span className="absolute inset-x-0 -bottom-2.5 sm:-bottom-3 h-0.5 bg-teal-700" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('doctor')}
            className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-teal-700 ${
              activeSection === 'doctor'
                ? 'text-teal-700 font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            بوابة الطبيب
            {activeSection === 'doctor' && (
              <span className="absolute inset-x-0 -bottom-2.5 sm:-bottom-3 h-0.5 bg-teal-700" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-teal-700 ${
              activeSection === 'admin'
                ? 'text-teal-700 font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            لوحة الإدارة
            {pendingConflictsCount > 0 && (
              <span className="mr-1 font-mono-tabular text-[11px] font-semibold text-amber-700">
                ({pendingConflictsCount})
              </span>
            )}
            {activeSection === 'admin' && (
              <span className="absolute inset-x-0 -bottom-2.5 sm:-bottom-3 h-0.5 bg-teal-700" />
            )}
          </button>
        </nav>

        {/* Zone 3: Cloud Connection Indicator + 1 Primary Action */}
        <div className="hidden sm:flex items-center gap-3 shrink-0">
          <span
            data-testid="cloud-status-indicator"
            title={cloudStatusDetail}
            className={`hidden md:inline-flex items-center text-xs font-medium whitespace-nowrap shrink-0 ${
              cloudStatus === 'connected' ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {statusLabel}
          </span>
          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>طباعة التقرير PDF</span>
          </button>
        </div>
      </div>

      {/* Slim mobile & small-tablet cloud status strip */}
      <div
        title={cloudStatusDetail}
        className={`md:hidden border-t border-slate-100 bg-slate-50/90 px-3 py-1 text-center text-[11px] font-medium ${
          cloudStatus === 'connected' ? 'text-emerald-800' : 'text-red-700'
        }`}
      >
        {statusLabel}
      </div>
    </header>
  );
};
