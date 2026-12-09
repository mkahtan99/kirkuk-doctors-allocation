import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileJson,
  FileSpreadsheet,
  Layers,
  ListOrdered,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import { AllocationResult, SystemState } from '../types/allocation';
import {
  exportCredentialsExcel,
  exportFullStateJson,
  exportResultsExcel,
} from '../utils/importExport';
import {
  buildOfficialReportSummary,
  OfficialReportSortMode,
} from '../utils/officialPrintReport';
import {
  formatDeadlineDisplayAr,
  parseLocalDateTimeInputToIso,
  sanitizeSubmissionDeadline,
} from '../utils/submissionDeadline';
import { getInactiveDoctors } from '../utils/doctorStatus';

interface AdminOverviewTabProps {
  state: SystemState;
  allocation: AllocationResult;
  canApproveResults: boolean;
  canToggleTags: boolean;
  canManageDoctors: boolean;
  canResolveTies: boolean;
  deadlineInput: string;
  onDeadlineInputChange: (value: string) => void;
  isSavingDeadline: boolean;
  deadlineNotice: { type: 'success' | 'error'; text: string } | null;
  onSaveDeadline: (iso: string) => Promise<void>;
  onCancelDeadline: () => Promise<void>;
  onClearDeadlineNotice: () => void;
  onSetDeadlineError: (msg: string) => void;
  onToggleSubmission: () => void;
  onToggleFinalized: () => void;
  onToggleShowTags: () => void;
  onOpenPrint: (sortMode?: OfficialReportSortMode) => void;
  onGoToSeatsTab: () => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  state,
  allocation,
  canApproveResults,
  canToggleTags,
  canManageDoctors,
  canResolveTies,
  deadlineInput,
  onDeadlineInputChange,
  isSavingDeadline,
  deadlineNotice,
  onSaveDeadline,
  onCancelDeadline,
  onClearDeadlineNotice,
  onSetDeadlineError,
  onToggleSubmission,
  onToggleFinalized,
  onToggleShowTags,
  onOpenPrint,
  onGoToSeatsTab,
}) => {
  const [printSortMode, setPrintSortMode] = useState<OfficialReportSortMode>('by_gpa');

  const summary = buildOfficialReportSummary(state.doctors, allocation);
  const inactiveCount = getInactiveDoctors(state.doctors).length;
  const activeSubmissionDeadline = sanitizeSubmissionDeadline(
    state.settings.submissionDeadline
  );

  return (
    <div className="space-y-6" data-testid="admin-tab-panel-overview">
      {/* 1. Quick Summary Statistics Strip (4 KPI Cards) */}
      <section aria-label="ملخص الإحصائيات السريعة">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                حالة التقديم والاعتماد
              </span>
              {state.settings.submissionOpen ? (
                <Unlock className="h-4 w-4 text-emerald-700" />
              ) : (
                <Lock className="h-4 w-4 text-red-700" />
              )}
            </div>
            <p className="font-display mt-2 text-base sm:text-lg font-bold text-slate-900">
              {state.settings.submissionOpen ? 'التقديم مفتوح 🟢' : 'التقديم مغلق 🔴'}
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              {state.settings.isFinalized
                ? 'النتائج معتمدة نهائياً'
                : 'وضع المسودة الحية'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                الأطباء المكملون للترشيح
              </span>
              <Users className="h-4 w-4 text-teal-700" />
            </div>
            <p className="font-mono-tabular mt-2 text-base sm:text-lg font-bold text-slate-900">
              {summary.completedDoctorsCount}{' '}
              <span className="text-xs font-semibold text-slate-500">
                / {summary.activeDoctorsCount} نشط
              </span>
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              غير المكملين: {summary.pendingDoctorsCount}
              {inactiveCount > 0 ? ` · معطّل: ${inactiveCount}` : ''}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                المقاعد المتاحة والمشغولة
              </span>
              <Layers className="h-4 w-4 text-slate-700" />
            </div>
            <p className="font-mono-tabular mt-2 text-base sm:text-lg font-bold text-slate-900">
              {summary.totalSeats}{' '}
              <span className="text-xs font-semibold text-teal-700">
                (مشغول {summary.filledSeats})
              </span>
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              المقاعد الشاغرة حالياً: {summary.vacantSeats}
            </p>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              summary.conflictsCount > 0
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                حالات التعادل المعلقة
              </span>
              {summary.conflictsCount > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-700" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              )}
            </div>
            <p
              className={`font-mono-tabular mt-2 text-base sm:text-lg font-bold ${
                summary.conflictsCount > 0 ? 'text-amber-900' : 'text-emerald-800'
              }`}
            >
              {summary.conflictsCount}
            </p>
            <div className="mt-1 flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500">
                {summary.conflictsCount > 0
                  ? 'تتطلب حسماً يدوياً'
                  : 'التوزيع صافٍ بدون تعادل'}
              </span>
              {summary.conflictsCount > 0 && canResolveTies && (
                <button
                  type="button"
                  onClick={onGoToSeatsTab}
                  className="text-[11px] font-bold text-amber-900 underline hover:text-amber-700"
                >
                  حسم الآن
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Prominent Official A4 Print Minutes Card */}
      <section
        data-testid="admin-official-print-card"
        className="rounded-xl border-2 border-teal-700/25 bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Printer className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                محضر التوزيع النهائي الرسمي (A4)
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                إصدار وطباعة المحضر الرسمي لدائرة صحة كركوك – شعبة التدريب والتطوير بترويسة رسمية
                متكاملة وجدول النتائج للأطباء النشطين وتذييل التوقيعات والمصادقة المتوافق مع ورق A4.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-open-official-print-btn"
            onClick={() => onOpenPrint(printSortMode)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>طباعة محضر التوزيع الرسمي (A4)</span>
          </button>
        </div>

        {/* Pre-Print Sort Mode Selector */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-semibold text-slate-700">
            طريقة ترتيب المحضر قبل الطباعة:
          </span>
          <div
            role="group"
            aria-label="اختيار طريقة ترتيب المحضر قبل الطباعة"
            className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              data-testid="admin-print-sort-gpa"
              onClick={() => setPrintSortMode('by_gpa')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                printSortMode === 'by_gpa'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5 text-teal-700" />
              <span>حسب المعدل التراكمي</span>
            </button>
            <button
              type="button"
              data-testid="admin-print-sort-specialty"
              onClick={() => setPrintSortMode('by_specialty')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                printSortMode === 'by_specialty'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-teal-700" />
              <span>مجمعاً حسب الاختصاص</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. Submission Control, Finalization & Public Tags Cards (RBAC-filtered) */}
      {(canApproveResults || canToggleTags) && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            canApproveResults && canToggleTags
              ? 'md:grid-cols-3'
              : canApproveResults
                ? 'md:grid-cols-2'
                : 'md:grid-cols-1'
          }`}
        >
          {canApproveResults && (
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    نافذة تعديل الرغبات
                  </h2>
                  {state.settings.submissionOpen ? (
                    <Unlock className="h-5 w-5 text-emerald-700" />
                  ) : (
                    <Lock className="h-5 w-5 text-amber-700" />
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {state.settings.submissionOpen
                    ? 'التقديم مفتوح حالياً: يمكن للأطباء تعديل وحفظ ترتيب رغباتهم.'
                    : 'التقديم مغلق حالياً: لا يمكن للأطباء تعديل رغباتهم.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleSubmission}
                className={`mt-4 w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${
                  state.settings.submissionOpen
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                {state.settings.submissionOpen ? 'إغلاق تعديل الرغبات' : 'فتح تعديل الرغبات'}
              </button>
            </div>
          )}

          {canApproveResults && (
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    الاعتماد النهائي للنتائج
                  </h2>
                  <ShieldCheck
                    className={`h-5 w-5 ${
                      state.settings.isFinalized ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {state.settings.isFinalized
                    ? 'النتائج معتمدة نهائياً وظاهرة للعموم بصفة نهائية مع قفل التعديل.'
                    : 'النتائج بوضع المسودة الحية. يوصى بحسم جميع حالات التعادل قبل الاعتماد النهائي.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleFinalized}
                disabled={!state.settings.isFinalized && allocation.conflicts.length > 0}
                className={`mt-4 w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  state.settings.isFinalized
                    ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {state.settings.isFinalized
                  ? 'إلغاء الاعتماد النهائي (عودة للمسودة)'
                  : allocation.conflicts.length > 0
                    ? 'احسم التعادل أولاً للاعتماد'
                    : 'الاعتماد النهائي للنتائج'}
              </button>
            </div>
          )}

          {canToggleTags && (
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  عرض الوسوم للعموم
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  التحكم بإظهار أو إخفاء وسوم الاختصاصات (MAJOR, MINOR, حافز, شحيح, محفظة) في
                  الواجهة العامة.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleShowTags}
                className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                {state.settings.showTagsPublicly
                  ? 'الوسوم ظاهرة — اضغط للإخفاء'
                  : 'الوسوم مخفية — اضغط للإظهار'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4. Automatic Submission Closing Deadline & Countdown Timer Card (RBAC: approve_results) */}
      {canApproveResults && (
        <section
          data-testid="admin-submission-deadline-card"
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  تاريخ ووقت إغلاق التقديم تلقائياً (العدّاد التنازلي)
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  خيار اختياري يظهر شريط عدّاد تنازلي للجميع في أعلى الموقع عند فتح التقديم، ويغلق
                  التقديم تلقائياً في قاعدة البيانات فور وصول العدّاد إلى الصفر مع تسجيل ذلك في سجل
                  العمليات.
                </p>
              </div>
            </div>

            <span
              data-testid="admin-current-deadline-badge"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                activeSubmissionDeadline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {activeSubmissionDeadline
                ? `موعد الإغلاق: ${formatDeadlineDisplayAr(activeSubmissionDeadline)}`
                : 'المؤقت غير مفعّل (إغلاق يدوي)'}
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              onClearDeadlineNotice();
              const parsed = parseLocalDateTimeInputToIso(deadlineInput);
              if (!parsed.valid) {
                onSetDeadlineError(parsed.error);
                return;
              }
              await onSaveDeadline(parsed.iso);
            }}
            className="space-y-3"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 max-w-sm">
                <label
                  htmlFor="admin-submission-deadline-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  تاريخ ووقت إغلاق التقديم تلقائياً
                </label>
                <input
                  id="admin-submission-deadline-input"
                  data-testid="admin-submission-deadline-input"
                  type="datetime-local"
                  dir="ltr"
                  value={deadlineInput}
                  onChange={(e) => {
                    onDeadlineInputChange(e.target.value);
                    onClearDeadlineNotice();
                  }}
                  className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  data-testid="admin-save-deadline-button"
                  disabled={isSavingDeadline || !deadlineInput.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isSavingDeadline ? 'جارٍ الحفظ...' : 'حفظ الموعد'}</span>
                </button>

                <button
                  type="button"
                  data-testid="admin-cancel-deadline-button"
                  disabled={isSavingDeadline || !activeSubmissionDeadline}
                  onClick={onCancelDeadline}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إلغاء المؤقت</span>
                </button>
              </div>
            </div>

            {deadlineNotice && (
              <div
                role="status"
                data-testid="admin-deadline-notice"
                className={`rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                  deadlineNotice.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {deadlineNotice.text}
              </div>
            )}
          </form>
        </section>
      )}

      {/* 5. Excel & Backup Exports */}
      <section aria-label="تصدير الملفات والتقارير">
        <div
          className={`grid grid-cols-1 gap-4 ${
            canManageDoctors ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                تصدير النتائج النهائية Excel
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                ملف Excel متعدد الأوراق يحتوي على ملخص الاختصاصات، النتائج التفصيلية، وقائمة
                الاحتياط.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportResultsExcel(state.specialties, state.doctors, allocation)}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>تحميل النتائج (.xlsx)</span>
            </button>
          </div>

          {canManageDoctors && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  جدول الحسابات وكلمات المرور
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  تصدير أسماء المستخدمين وكلمات المرور الفردية لجميع الأطباء لتوزيعها رسمياً.
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportCredentialsExcel(state.doctors)}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>تصدير الحسابات (.xlsx)</span>
              </button>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                نسخة احتياطية كاملة (JSON)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                تنزيل نسخة احتياطية كاملة من بيانات الأطباء والاختصاصات والإعدادات بصيغة JSON.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportFullStateJson(state)}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <FileJson className="h-4 w-4 text-slate-600" />
              <span>تصدير نسخة النظام الكاملة (JSON)</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
