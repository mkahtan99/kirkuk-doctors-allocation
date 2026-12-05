import React from 'react';
import { X, Printer } from 'lucide-react';
import {
  AllocationResult,
  Doctor,
  Specialty,
  SystemSettings,
} from '../types/allocation';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from '../utils/doctorRanking';
import { getActiveDoctors } from '../utils/doctorStatus';

interface PrintableReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialties: Specialty[];
  doctors: Doctor[];
  allocation: AllocationResult;
  settings: SystemSettings;
}

export const PrintableReportModal: React.FC<PrintableReportModalProps> = ({
  isOpen,
  onClose,
  specialties,
  doctors,
  allocation,
  settings,
}) => {
  if (!isOpen) return null;

  const activeDoctors = getActiveDoctors(doctors);
  const docMap = new Map(activeDoctors.map((d) => [d.id, d]));
  const dynamicRankByDoctorId = buildDynamicRankMap(activeDoctors);
  const waitlistSorted = sortDoctorsByGpaDesc(
    allocation.waitlistDoctorIds
      .map((id) => docMap.get(id))
      .filter((d): d is Doctor => Boolean(d))
  );
  const todayStr = new Date().toLocaleDateString('ar-IQ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-report-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:overflow-visible print:bg-white print:p-0"
    >
      <div className="print-container mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Non-printing Toolbar */}
        <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 rounded-t-xl">
          <div>
            <h2 id="print-report-title" className="font-display text-base font-bold text-slate-900">
              معاينة التقرير الرسمي للطباعة (PDF)
            </h2>
            <p className="text-xs text-slate-500">
              استخدم زر الطباعة أدناه واختر &quot;حفظ بتنسيق PDF&quot; للحصول على نسخة رسمية معتمدة.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة / حفظ كملف PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق معاينة الطباعة"
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Content */}
        <div className="p-6 sm:p-10 print:p-0">
          {/* Official Header */}
          <div className="border-b-2 border-slate-900 pb-4 mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-600">جمهورية العراق — وزارة الصحة</p>
              <h1 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                دائرة صحة كركوك — لجنة التوزيع الإلكتروني للاختصاصات الطبية
              </h1>
              <p className="text-sm text-slate-700 mt-1">
                التقرير التفصيلي لنتائج توزيع الأطباء على البرامج التدريبية
              </p>
            </div>
            <div className="text-left text-xs text-slate-700 space-y-1 shrink-0">
              <p>التاريخ: {todayStr}</p>
              <p className="font-semibold">
                الحالة:{' '}
                {settings.isFinalized ? 'معتمد نهائياً' : 'مسودة حية (توزيع أولي)'}
              </p>
              <p className="tabular-nums">
                إجمالي المقاعد: <span className="font-mono-tabular font-semibold">{allocation.totalSeats}</span> | المشغولة:{' '}
                <span className="font-mono-tabular font-semibold">{allocation.filledSeats}</span> | المتقدمين:{' '}
                <span className="font-mono-tabular font-semibold">{activeDoctors.length}</span>
              </p>
            </div>
          </div>

          {allocation.conflicts.length > 0 && (
            <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              تنبيه: توجد {allocation.conflicts.length} حالة تعادل في المعدل التراكمي معلقة بانتظار
              الحسم اليدوي من قبل الإدارة.
            </div>
          )}

          {/* Specialties Breakdown */}
          <div className="space-y-5">
            {specialties.map((spec) => {
              const acceptedIds = allocation.bySpecialtyId[spec.id] || [];
              const held = allocation.heldSeatsBySpecialty[spec.id] || 0;
              return (
                <div
                  key={spec.id}
                  className="print-break-inside-avoid border border-slate-300 rounded-lg overflow-hidden"
                >
                  <div className="flex items-center justify-between bg-slate-100 px-4 py-2 border-b border-slate-300">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-slate-500">
                        {String(spec.order).padStart(2, '0')}
                      </span>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        {spec.name}
                      </h3>
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-slate-700">
                      المقاعد: {acceptedIds.length} / {spec.seats}
                      {held > 0 ? ` (محتجز للتعادل: ${held})` : ''}
                    </div>
                  </div>

                  {spec.seats === 0 ? (
                    <p className="px-4 py-2 text-xs text-slate-500">
                      اختصاص بدون مقاعد مخصصة حالياً (0 مقعد).
                    </p>
                  ) : acceptedIds.length === 0 ? (
                    <p className="px-4 py-2 text-xs text-slate-500">
                      لا يوجد مقبولون في هذا الاختصاص حتى الآن.
                    </p>
                  ) : (
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-3 py-1.5 font-semibold w-12">ت</th>
                          <th className="px-3 py-1.5 font-semibold w-16">التسلسل</th>
                          <th className="px-3 py-1.5 font-semibold">الاسم الكامل</th>
                          <th className="px-3 py-1.5 font-semibold w-24">المعدل</th>
                          <th className="px-3 py-1.5 font-semibold">محل الاشتغال</th>
                          <th className="px-3 py-1.5 font-semibold w-20">الرغبة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {acceptedIds.map((docId, idx) => {
                          const doc = docMap.get(docId);
                          const alloc = allocation.byDoctorId[docId];
                          if (!doc) return null;
                          return (
                            <tr key={docId}>
                              <td className="px-3 py-1.5 font-mono-tabular">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-mono-tabular">
                                {dynamicRankByDoctorId.get(docId) ?? doc.seq}
                              </td>
                              <td className="px-3 py-1.5 font-medium text-slate-900">
                                {doc.fullName}
                              </td>
                              <td className="px-3 py-1.5 font-mono-tabular font-semibold">
                                {Number(doc.gpa.toFixed(5))}
                              </td>
                              <td className="px-3 py-1.5 text-slate-600">{doc.workplace}</td>
                              <td className="px-3 py-1.5 font-mono-tabular text-slate-600">
                                #{alloc?.matchedChoiceRank ?? '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>

          {/* Waitlist Section */}
          {allocation.waitlistDoctorIds.length > 0 && (
            <div className="print-break-inside-avoid mt-8 border border-slate-300 rounded-lg overflow-hidden">
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-300 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  قائمة الأطباء الاحتياط / غير المقبولين
                </h3>
                <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                  العدد: {allocation.waitlistDoctorIds.length}
                </span>
              </div>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-1.5 font-semibold w-16">التسلسل</th>
                    <th className="px-3 py-1.5 font-semibold">الاسم الكامل</th>
                    <th className="px-3 py-1.5 font-semibold w-24">المعدل</th>
                    <th className="px-3 py-1.5 font-semibold">محل الاشتغال</th>
                    <th className="px-3 py-1.5 font-semibold">السكن</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {waitlistSorted.map((doc) => (
                    <tr key={doc.id}>
                      <td className="px-3 py-1.5 font-mono-tabular">
                        {dynamicRankByDoctorId.get(doc.id) ?? doc.seq}
                      </td>
                      <td className="px-3 py-1.5 font-medium">{doc.fullName}</td>
                      <td className="px-3 py-1.5 font-mono-tabular">{Number(doc.gpa.toFixed(5))}</td>
                      <td className="px-3 py-1.5 text-slate-600">{doc.workplace}</td>
                      <td className="px-3 py-1.5 text-slate-600">{doc.residence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Official Signature Footer */}
          <div className="print-break-inside-avoid mt-10 grid grid-cols-3 gap-6 border-t border-slate-300 pt-6 text-center text-xs text-slate-700">
            <div>
              <p className="font-bold">عضو لجنة التوزيع</p>
              <p className="mt-8 text-slate-400">التوقيع: ........................</p>
            </div>
            <div>
              <p className="font-bold">رئيس شعبة التدريب والتطوير</p>
              <p className="mt-8 text-slate-400">التوقيع: ........................</p>
            </div>
            <div>
              <p className="font-bold">مدير عام دائرة صحة كركوك</p>
              <p className="mt-8 text-slate-400">التوقيع والختم: ..................</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
