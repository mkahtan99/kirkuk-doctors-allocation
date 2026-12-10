import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  CheckCircle2,
  Clock,
  Layers,
  ListChecks,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import { AllocationResult, Specialty, SystemSettings } from '../types/allocation';
import { buildSeatsSummaryBreakdown } from '../utils/seatsSummary';
import {
  formatArabicSpecialtiesLabel,
  MAX_DOCTOR_PREFERENCES,
  resolveMinPreferences,
} from '../utils/allocationViews';
import {
  computeCountdownParts,
  formatDeadlineDisplayAr,
  isSubmissionEffectivelyOpen,
  sanitizeSubmissionDeadline,
} from '../utils/submissionDeadline';

interface SeatsSummaryModalProps {
  isOpen: boolean;
  specialties: Specialty[];
  allocation: AllocationResult;
  onClose: () => void;
  onViewBySpecialty: () => void;
}

export const SeatsSummaryModal: React.FC<SeatsSummaryModalProps> = ({
  isOpen,
  specialties,
  allocation,
  onClose,
  onViewBySpecialty,
}) => {
  const [activeBucket, setActiveBucket] = useState<'vacant' | 'full'>('vacant');

  const summary = useMemo(
    () => buildSeatsSummaryBreakdown(specialties, allocation),
    [specialties, allocation]
  );

  useEffect(() => {
    if (!isOpen) return;
    setActiveBucket(summary.vacantSpecialties.length > 0 ? 'vacant' : 'full');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seats-summary-modal-title"
      data-testid="seats-summary-modal"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-800">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="seats-summary-modal-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900"
              >
                ملخص المقاعد المتاحة والاختصاصات الشاغرة
              </h2>
              <p className="text-xs text-slate-500">
                توزيع حي لمقاعد الاختصاصات الطبية ({specialties.length} اختصاصاً)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة ملخص المقاعد"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 3-Box Summary */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center">
              <p className="text-[11px] font-medium text-slate-500">إجمالي المقاعد</p>
              <p
                data-testid="seats-modal-total"
                className="font-mono-tabular mt-1 text-xl sm:text-2xl font-bold text-slate-900"
              >
                {summary.totalSeats}
              </p>
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-center">
              <p className="text-[11px] font-medium text-teal-800">المقاعد المشغولة</p>
              <p
                data-testid="seats-modal-filled"
                className="font-mono-tabular mt-1 text-xl sm:text-2xl font-bold text-teal-800"
              >
                {summary.filledSeats}
              </p>
              {summary.heldSeats > 0 && (
                <p className="font-mono-tabular text-[10px] font-semibold text-amber-700">
                  +{summary.heldSeats} للتعادل
                </p>
              )}
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-800">المقاعد الشاغرة</p>
              <p
                data-testid="seats-modal-remaining"
                className="font-mono-tabular mt-1 text-xl sm:text-2xl font-bold text-emerald-700"
              >
                {summary.remainingSeats}
              </p>
            </div>
          </div>

          {/* Bucket Switcher Tabs */}
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              data-testid="seats-modal-tab-vacant"
              onClick={() => setActiveBucket('vacant')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeBucket === 'vacant'
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              الاختصاصات ذات الشاغر ({summary.vacantSpecialties.length})
            </button>
            <button
              type="button"
              data-testid="seats-modal-tab-full"
              onClick={() => setActiveBucket('full')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                activeBucket === 'full'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              الاختصاصات الممتلئة ({summary.fullSpecialties.length})
            </button>
          </div>

          {/* List Content */}
          {activeBucket === 'vacant' ? (
            summary.vacantSpecialties.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-teal-700" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  جميع المقاعد المتاحة مشغولة حالياً
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  يمكنك الاطلاع على تبويب «الاختصاصات الممتلئة» أو عرض التفاصيل الكاملة حسب
                  الاختصاص.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                {summary.vacantSpecialties.map((item) => (
                  <div
                    key={item.specialtyId}
                    data-testid={`vacant-spec-row-${item.specialtyId}`}
                    className="flex items-center justify-between gap-3 bg-white px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        <span className="font-mono-tabular text-xs font-normal text-slate-400 ml-1.5">
                          {String(item.order).padStart(2, '0')}
                        </span>
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        مشغول: <span className="font-mono-tabular">{item.filledSeats}</span>
                        {item.heldSeats > 0 && ` · تعادل: ${item.heldSeats}`}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 whitespace-nowrap shrink-0 tabular-nums">
                      <span>متبقي</span>
                      <span className="font-mono-tabular">{item.remainingSeats}</span>
                      <span className="font-normal text-emerald-700">من أصل</span>
                      <span className="font-mono-tabular">{item.totalSeats}</span>
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                {summary.fullSpecialties.map((item) => (
                  <div
                    key={item.specialtyId}
                    className="flex items-center justify-between gap-3 bg-white px-4 py-2.5"
                  >
                    <p className="text-sm font-medium text-slate-900 truncate min-w-0">
                      <span className="font-mono-tabular text-xs text-slate-400 ml-1.5">
                        {String(item.order).padStart(2, '0')}
                      </span>
                      {item.name}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular text-xs font-semibold whitespace-nowrap shrink-0 ${
                        item.heldSeats > 0
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.heldSeats > 0
                        ? `${item.filledSeats}/${item.totalSeats} (+${item.heldSeats} تعادل)`
                        : `ممتلئ (${item.filledSeats}/${item.totalSeats})`}
                    </span>
                  </div>
                ))}
              </div>

              {summary.zeroSeatSpecialties.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">
                    اختصاصات بدون مقاعد مخصصة ({summary.zeroSeatSpecialties.length}):{' '}
                  </span>
                  {summary.zeroSeatSpecialties.map((s) => s.name).join('، ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            data-testid="seats-modal-go-specialties"
            onClick={onViewBySpecialty}
            className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-teal-800"
          >
            <span>عرض التفاصيل حسب الاختصاص</span>
            <ArrowUpLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};

interface SubmissionStatusModalProps {
  isOpen: boolean;
  settings: SystemSettings;
  onClose: () => void;
  maxPreferences?: number;
  onGoToDoctorPortal: () => void;
}

export const SubmissionStatusModal: React.FC<SubmissionStatusModalProps> = ({
  isOpen,
  settings,
  maxPreferences = MAX_DOCTOR_PREFERENCES,
  onClose,
  onGoToDoctorPortal,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isOpenNow = isSubmissionEffectivelyOpen(settings, nowMs);
  const effectiveMaxPrefs = Math.max(1, maxPreferences);
  const minPrefs = resolveMinPreferences(settings.minPreferences, effectiveMaxPrefs);
  const cleanDeadline = sanitizeSubmissionDeadline(settings.submissionDeadline);
  const countdown = computeCountdownParts(cleanDeadline, nowMs);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-status-modal-title"
      data-testid="submission-status-modal"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isOpenNow
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {isOpenNow ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </span>
            <div>
              <h2
                id="submission-status-modal-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900"
              >
                حالة التقديم الإلكتروني
              </h2>
              <p className="text-xs text-slate-500">
                تفاصيل نافذة تقديم وترتيب رغبات الاختصاصات الطبية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة حالة التقديم"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Status Banner */}
          <div
            className={`rounded-xl border p-4 ${
              isOpenNow
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-red-200 bg-red-50/70'
            }`}
          >
            <p className="text-xs font-medium text-slate-600">الحالة الحالية للنظام</p>
            <p
              data-testid="status-modal-state-label"
              className={`mt-1 text-lg font-bold ${
                isOpenNow ? 'text-emerald-800' : 'text-red-800'
              }`}
            >
              {isOpenNow ? 'التقديم مفتوح حالياً 🟢' : 'التقديم مغلق حالياً 🔴'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {isOpenNow
                ? 'يمكن للأطباء النشطين تسجيل الدخول عبر «بوابة الطبيب» لاختيار وترتيب رغباتهم وتعديلها حتى موعد الإغلاق.'
                : settings.isFinalized
                  ? 'تم اعتماد نتائج التوزيع نهائياً من قِبل الإدارة وأُغلقت نافذة التعديل.'
                  : 'نافذة تعديل الرغبات مغلقة حالياً من قِبل الإدارة — يمكنك الاطلاع على النتائج الحية فقط.'}
            </p>
          </div>

          {/* Rules & Timer Info */}
          <div className="space-y-2.5">
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <ListChecks className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  الحد الأدنى الحالي للاختيارات المطلوبة
                </p>
                <p
                  data-testid="status-modal-min-prefs"
                  className="mt-0.5 text-sm font-bold text-slate-900"
                >
                  {formatArabicSpecialtiesLabel(minPrefs)}{' '}
                  <span className="font-mono-tabular text-xs font-normal text-slate-500">
                    (الحد الأقصى: {effectiveMaxPrefs})
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Clock className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  موعد الإغلاق التلقائي للتقديم
                </p>
                {cleanDeadline && isOpenNow && countdown.isValid && !countdown.isExpired ? (
                  <>
                    <p
                      data-testid="status-modal-deadline"
                      className="mt-0.5 text-sm font-bold text-slate-900"
                    >
                      {formatDeadlineDisplayAr(cleanDeadline)}
                    </p>
                    <p className="font-mono-tabular mt-0.5 text-xs font-semibold text-teal-700">
                      المتبقي: {countdown.days} يوم · {countdown.hours} ساعة ·{' '}
                      {countdown.minutes} دقيقة · {countdown.seconds} ثانية
                    </p>
                  </>
                ) : (
                  <p
                    data-testid="status-modal-deadline"
                    className="mt-0.5 text-sm font-semibold text-slate-700"
                  >
                    غير محدد (يُغلق يدوياً من قِبل الإدارة)
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          {isOpenNow ? (
            <button
              type="button"
              data-testid="status-modal-go-doctor-portal"
              onClick={onGoToDoctorPortal}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              <span>الانتقال إلى بوابة الطبيب</span>
              <ArrowUpLeft className="h-4 w-4" />
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-500">
              التقديم غير متاح حالياً
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
