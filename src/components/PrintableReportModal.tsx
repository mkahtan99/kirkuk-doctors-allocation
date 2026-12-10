import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, ListOrdered, Layers, AlertTriangle, FlaskConical } from 'lucide-react';
import {
  AllocationResult,
  Doctor,
  Specialty,
  SystemSettings,
} from '../types/allocation';
import {
  buildOfficialGpaReportRows,
  buildOfficialReportSummary,
  buildOfficialSpecialtyGroups,
  formatOfficialPrintTimestamp,
  OFFICIAL_PRINT_SIGNATURES,
  OfficialReportSortMode,
} from '../utils/officialPrintReport';
import { isTrialModeActive } from '../utils/trialSeatsMode';

interface PrintableReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialties: Specialty[];
  doctors: Doctor[];
  allocation: AllocationResult;
  settings: SystemSettings;
  initialSortMode?: OfficialReportSortMode;
}

export const PrintableReportModal: React.FC<PrintableReportModalProps> = ({
  isOpen,
  onClose,
  specialties,
  doctors,
  allocation,
  settings,
  initialSortMode = 'by_gpa',
}) => {
  const [sortMode, setSortMode] = useState<OfficialReportSortMode>(initialSortMode);
  const [printTimestamp, setPrintTimestamp] = useState<string>(() =>
    formatOfficialPrintTimestamp()
  );

  useEffect(() => {
    if (!isOpen) return;
    setSortMode(initialSortMode);
    setPrintTimestamp(formatOfficialPrintTimestamp(new Date()));
  }, [isOpen, initialSortMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const summary = useMemo(
    () => buildOfficialReportSummary(doctors, allocation),
    [doctors, allocation]
  );

  const gpaRows = useMemo(
    () => buildOfficialGpaReportRows(doctors, allocation),
    [doctors, allocation]
  );

  const specialtyData = useMemo(
    () => buildOfficialSpecialtyGroups(specialties, doctors, allocation),
    [specialties, doctors, allocation]
  );

  if (!isOpen) return null;

  const trialActive = isTrialModeActive(settings);

  const handlePrint = () => {
    setPrintTimestamp(formatOfficialPrintTimestamp(new Date()));
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-report-title"
      data-testid="official-print-modal"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 p-3 sm:p-5 print:static print:inset-auto print:z-auto print:overflow-visible print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="print-container mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Non-printing Toolbar */}
        <div className="no-print sticky top-0 z-10 flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-6 rounded-t-xl lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2
                id="print-report-title"
                className="font-display text-sm sm:text-base font-bold text-slate-900"
              >
                معاينة محضر التوزيع الرسمي للطباعة (A4)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500">
                اختر طريقة الترتيب ثم اضغط طباعة أو &quot;حفظ بتنسيق PDF&quot; بحجم ورق A4.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق معاينة الطباعة"
              className="lg:hidden rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sort Mode Switcher */}
            <div
              role="group"
              aria-label="طريقة ترتيب محضر التوزيع الرسمي"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
            >
              <button
                type="button"
                data-testid="print-mode-by-gpa"
                onClick={() => setSortMode('by_gpa')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortMode === 'by_gpa'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>حسب المعدل التراكمي</span>
              </button>
              <button
                type="button"
                data-testid="print-mode-by-specialty"
                onClick={() => setSortMode('by_specialty')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortMode === 'by_specialty'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>مجمعاً حسب الاختصاص</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="trigger-browser-print-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة / حفظ كملف PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق معاينة الطباعة"
              className="hidden lg:inline-flex rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Content */}
        <div
          dir="rtl"
          data-testid="official-print-sheet"
          className="p-5 sm:p-10 print:p-0 text-slate-900"
        >
          {/* Official Government Header */}
          <header className="border-b-2 border-slate-900 pb-4 mb-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-slate-800">
                  جمهورية العراق – وزارة الصحة
                </p>
                <p className="text-xs sm:text-sm font-bold text-slate-900">
                  دائرة صحة كركوك – شعبة التدريب والتطوير
                </p>
              </div>
              <div className="text-left text-[11px] sm:text-xs text-slate-700 space-y-0.5 shrink-0">
                <p>
                  <span className="font-semibold text-slate-900">تاريخ ووقت الطباعة:</span>{' '}
                  <span className="tabular-nums">{printTimestamp}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-900">حالة الاعتماد:</span>{' '}
                  <span className="font-bold">
                    {settings.isFinalized ? 'معتمد نهائياً' : 'مسودة حية (توزيع أولي)'}
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-center">
              <h1 className="font-display text-base sm:text-xl font-extrabold text-slate-900">
                محضر التوزيع النهائي للأطباء المقيمين (حسب المعدل والرغبة)
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-600">
                {sortMode === 'by_gpa'
                  ? 'كشف موحّد مرتب تنازلياً حسب المعدل التراكمي الدقيق للأطباء النشطين'
                  : `كشف تفصيلي مجمّع حسب الاختصاصات الطبية المعتمدة (${specialties.length} اختصاصاً)`}
              </p>
            </div>

            {/* Official Summary Bar */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-center text-xs">
              <div className="rounded-md border border-slate-300 px-3 py-2">
                <p className="text-[11px] text-slate-600">إجمالي الأطباء النشطين</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                  {summary.activeDoctorsCount}
                </p>
              </div>
              <div className="rounded-md border border-slate-300 px-3 py-2">
                <p className="text-[11px] text-slate-600">المكملون للترشيح</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                  {summary.completedDoctorsCount} / {summary.activeDoctorsCount}
                </p>
              </div>
              <div className="rounded-md border border-slate-300 px-3 py-2">
                <p className="text-[11px] text-slate-600">إجمالي المقاعد المتاحة</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                  {summary.totalSeats}
                </p>
              </div>
              <div className="rounded-md border border-slate-300 px-3 py-2">
                <p className="text-[11px] text-slate-600">المشغولة / الشاغرة</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                  {summary.filledSeats} / {summary.vacantSeats}
                </p>
              </div>
            </div>
          </header>

          {trialActive && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              <FlaskConical className="h-4 w-4 shrink-0 text-amber-800" />
              <span>
                ملاحظة: هذه النسخة صادرة أثناء تفعيل الوضع التجريبي المباشر للمقاعد وليست
                بالمقاعد الأصلية المعتمدة بعد.
              </span>
            </div>
          )}

          {allocation.conflicts.length > 0 && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                تنبيه: توجد ({allocation.conflicts.length}) حالة تعادل في المعدل التراكمي معلقة
                بانتظار الحسم اليدوي من قِبل اللجنة.
              </span>
            </div>
          )}

          {/* MODE 1: Unified Official Table Sorted by Exact GPA */}
          {sortMode === 'by_gpa' ? (
            <div className="overflow-x-auto print:overflow-visible">
              <table
                data-testid="official-print-gpa-table"
                className="w-full border-collapse border border-slate-400 text-right text-xs"
              >
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-400 px-2.5 py-2 font-bold text-center w-14">
                      التسلسل
                    </th>
                    <th className="border border-slate-400 px-3 py-2 font-bold">
                      اسم الطبيب الكامل
                    </th>
                    <th className="border border-slate-400 px-2.5 py-2 font-bold text-center w-28">
                      المعدل التراكمي الدقيق
                    </th>
                    <th className="border border-slate-400 px-3 py-2 font-bold">
                      الاختصاص المرشح له
                    </th>
                    <th className="border border-slate-400 px-2.5 py-2 font-bold text-center w-28">
                      رقم الرغبة المتحققة
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {gpaRows.map((row) => (
                    <tr
                      key={row.doctorId}
                      className="print-break-inside-avoid odd:bg-white even:bg-slate-50/50"
                    >
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular font-semibold text-slate-700">
                        {row.rank}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold text-slate-900">
                        {row.fullName}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular font-bold text-slate-900">
                        {row.gpaFormatted}
                      </td>
                      <td
                        className={`border border-slate-300 px-3 py-1.5 font-medium ${
                          row.status === 'accepted'
                            ? 'text-slate-900'
                            : row.status === 'tie_pending'
                              ? 'text-amber-800 font-semibold'
                              : 'text-slate-500'
                        }`}
                      >
                        {row.specialtyName}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono-tabular font-semibold text-slate-700">
                        {row.choiceRankLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* MODE 2: Grouped by Official 32 Specialties */
            <div data-testid="official-print-specialty-groups" className="space-y-5">
              {specialtyData.groups.map((group) => (
                <section
                  key={group.specialty.id}
                  className="border border-slate-400 rounded-md overflow-hidden"
                >
                  <div className="print-avoid-break-after flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-3.5 py-2 border-b border-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-slate-600">
                        {String(group.specialty.order).padStart(2, '0')}
                      </span>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        {group.specialty.name}
                      </h3>
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-slate-800">
                      المقبولون: {group.filledCount} / المقاعد: {group.seats}
                      {group.heldCount > 0 ? ` (محتجز للتعادل: ${group.heldCount})` : ''}
                    </div>
                  </div>

                  {group.seats === 0 ? (
                    <p className="px-3.5 py-2 text-xs text-slate-500">
                      اختصاص بدون مقاعد مخصصة حالياً (0 مقعد).
                    </p>
                  ) : group.rows.length === 0 ? (
                    <p className="px-3.5 py-2 text-xs text-slate-500">
                      لا يوجد أطباء مرشحون في هذا الاختصاص حتى الآن.
                    </p>
                  ) : (
                    <table className="w-full border-collapse text-right text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-800">
                          <th className="border-b border-l border-slate-300 px-2.5 py-1.5 font-bold text-center w-12">
                            ت
                          </th>
                          <th className="border-b border-l border-slate-300 px-2.5 py-1.5 font-bold text-center w-20">
                            التسلسل العام
                          </th>
                          <th className="border-b border-l border-slate-300 px-3 py-1.5 font-bold">
                            اسم الطبيب الكامل
                          </th>
                          <th className="border-b border-l border-slate-300 px-2.5 py-1.5 font-bold text-center w-28">
                            المعدل التراكمي الدقيق
                          </th>
                          <th className="border-b border-slate-300 px-2.5 py-1.5 font-bold text-center w-28">
                            رقم الرغبة المتحققة
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((row) => (
                          <tr
                            key={row.doctorId}
                            className="print-break-inside-avoid border-b border-slate-200 last:border-b-0 odd:bg-white even:bg-slate-50/40"
                          >
                            <td className="border-l border-slate-200 px-2.5 py-1.5 text-center font-mono-tabular text-slate-600">
                              {row.specialtyIndex}
                            </td>
                            <td className="border-l border-slate-200 px-2.5 py-1.5 text-center font-mono-tabular font-semibold text-slate-700">
                              {row.rank}
                            </td>
                            <td className="border-l border-slate-200 px-3 py-1.5 font-semibold text-slate-900">
                              {row.fullName}
                            </td>
                            <td className="border-l border-slate-200 px-2.5 py-1.5 text-center font-mono-tabular font-bold text-slate-900">
                              {row.gpaFormatted}
                            </td>
                            <td className="px-2.5 py-1.5 text-center font-mono-tabular font-semibold text-slate-700">
                              {row.choiceRankLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              ))}

              {/* Unallocated / Pending / Tie Active Doctors Section */}
              {specialtyData.unallocatedRows.length > 0 && (
                <section className="border border-slate-400 rounded-md overflow-hidden mt-6">
                  <div className="print-avoid-break-after flex items-center justify-between bg-slate-100 px-3.5 py-2 border-b border-slate-400">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      الأطباء النشطون غير المرشحين / الاحتياط / غير المكملين
                    </h3>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-800">
                      العدد: {specialtyData.unallocatedRows.length}
                    </span>
                  </div>
                  <table className="w-full border-collapse text-right text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-800">
                        <th className="border-b border-l border-slate-300 px-2.5 py-1.5 font-bold text-center w-16">
                          التسلسل
                        </th>
                        <th className="border-b border-l border-slate-300 px-3 py-1.5 font-bold">
                          اسم الطبيب الكامل
                        </th>
                        <th className="border-b border-l border-slate-300 px-2.5 py-1.5 font-bold text-center w-28">
                          المعدل التراكمي الدقيق
                        </th>
                        <th className="border-b border-slate-300 px-3 py-1.5 font-bold">
                          الحالة
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {specialtyData.unallocatedRows.map((row) => (
                        <tr
                          key={row.doctorId}
                          className="print-break-inside-avoid border-b border-slate-200 last:border-b-0"
                        >
                          <td className="border-l border-slate-200 px-2.5 py-1.5 text-center font-mono-tabular font-semibold text-slate-700">
                            {row.rank}
                          </td>
                          <td className="border-l border-slate-200 px-3 py-1.5 font-semibold text-slate-900">
                            {row.fullName}
                          </td>
                          <td className="border-l border-slate-200 px-2.5 py-1.5 text-center font-mono-tabular font-bold text-slate-900">
                            {row.gpaFormatted}
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">{row.specialtyName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>
          )}

          {/* Official 4-Column Signatures Table at End of Minutes */}
          <footer
            data-testid="official-print-signatures"
            className="print-break-inside-avoid mt-8 pt-4"
          >
            <p className="mb-2.5 text-xs font-bold text-slate-800">
              توقيعات أعضاء اللجنة والمصادقة الرسمية:
            </p>
            <table className="w-full table-fixed border-collapse border border-slate-400 text-center text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  {OFFICIAL_PRINT_SIGNATURES.map((sig, idx) => (
                    <th
                      key={`${sig.role}_${idx}`}
                      className="border border-slate-400 px-2 py-2.5 font-bold leading-snug"
                    >
                      {sig.role}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {OFFICIAL_PRINT_SIGNATURES.map((sig, idx) => (
                    <td
                      key={`sig_cell_${idx}`}
                      className="border border-slate-400 px-2 pt-14 pb-3 align-bottom text-[11px] text-slate-500"
                    >
                      <div className="mx-auto w-4/5 border-t border-dashed border-slate-400 pt-1.5">
                        {sig.lineLabel}
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </footer>
        </div>
      </div>
    </div>
  );
};
