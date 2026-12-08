import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  UserX,
  X,
} from 'lucide-react';
import {
  AllocationResult,
  Doctor,
  Specialty,
} from '../types/allocation';
import { isDoctorActive } from '../utils/doctorStatus';
import {
  buildDoctorPreferenceRows,
  formatDoctorPreferencesClipboardText,
} from '../utils/doctorPreferencesModal';

interface DoctorPreferencesModalProps {
  doctor: Doctor | null;
  dynamicRank?: number;
  specialties: Specialty[];
  allocation: AllocationResult;
  onClose: () => void;
}

export const DoctorPreferencesModal: React.FC<DoctorPreferencesModalProps> = ({
  doctor,
  dynamicRank,
  specialties,
  allocation,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [doctor?.id]);

  useEffect(() => {
    if (!doctor) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doctor, onClose]);

  const rows = useMemo(() => {
    if (!doctor) return [];
    return buildDoctorPreferenceRows(doctor, specialties, allocation);
  }, [doctor, specialties, allocation]);

  if (!doctor) return null;

  const active = isDoctorActive(doctor);
  const alloc = allocation.byDoctorId[doctor.id];
  const hasSubmitted = rows.length > 0;

  const handleCopyPreferences = async () => {
    const text = formatDoctorPreferencesClipboardText(
      doctor,
      dynamicRank,
      rows,
      allocation
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy if clipboard API is unavailable
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-preferences-modal-title"
      data-testid="doctor-preferences-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-teal-700">
                تفاصيل اختيارات ورغبات المتقدم (للمشرفين المخوّلين فقط)
              </p>
              <h2
                id="doctor-preferences-modal-title"
                className="font-display mt-0.5 text-lg font-bold text-slate-900 truncate"
              >
                {doctor.fullName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة رغبات الطبيب"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Doctor Summary Card */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">المعدل التراكمي</p>
              <p className="font-mono-tabular mt-0.5 text-sm font-bold text-teal-800">
                {Number(doctor.gpa.toFixed(5))}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">التسلسل العام</p>
              <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                {active && dynamicRank !== undefined ? `#${dynamicRank}` : 'مستبعد'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">حالة التقديم</p>
              <p className="mt-0.5 text-xs font-bold">
                {!active ? (
                  <span className="inline-flex items-center gap-1 text-red-700">
                    <UserX className="h-3.5 w-3.5" />
                    حساب مُلغى تفعيله
                  </span>
                ) : hasSubmitted ? (
                  <span className="inline-flex items-center gap-1 text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    مكتمل ({rows.length} رغبة)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    لم يقدّم بعد
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">محل الاشتغال</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-800 truncate" title={doctor.workplace}>
                {doctor.workplace || '—'}
              </p>
            </div>
          </div>

          {/* Current Allocation Result Card */}
          <div
            data-testid="modal-doctor-allocation-summary"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${
              !active
                ? 'border-red-200 bg-red-50/70'
                : alloc?.status === 'accepted'
                  ? 'border-emerald-300 bg-emerald-50/70'
                  : alloc?.status === 'tie_pending'
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Award
                className={`h-5 w-5 shrink-0 ${
                  !active
                    ? 'text-red-700'
                    : alloc?.status === 'accepted'
                      ? 'text-emerald-700'
                      : alloc?.status === 'tie_pending'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                }`}
              />
              <div>
                <p className="text-[11px] font-medium text-slate-600">النتيجة الحالية في التوزيع</p>
                <p className="text-sm font-bold text-slate-900">
                  {!active
                    ? 'مستبعد من التوزيع (حساب مُلغى تفعيله)'
                    : alloc?.status === 'accepted'
                      ? alloc.specialtyName
                      : alloc?.status === 'tie_pending'
                        ? 'معلق لكسر التعادل اليدوي'
                        : hasSubmitted
                          ? 'لم يُرشّح حالياً (قائمة انتظار / احتياط)'
                          : 'لم يُرشّح / لم يقدّم بعد'}
                </p>
              </div>
            </div>

            {active && alloc?.status === 'accepted' && alloc.matchedChoiceRank && (
              <span className="rounded-lg border border-emerald-300 bg-white px-3 py-1 font-mono-tabular text-xs font-bold text-emerald-800">
                الرغبة المتحققة: #{alloc.matchedChoiceRank}
              </span>
            )}
          </div>

          {/* Preferences Table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-xs font-bold text-slate-800">
                قائمة الرغبات المرتبة حسب الأولوية
              </h3>
              <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                {rows.length} رغبة
              </span>
            </div>

            {rows.length === 0 ? (
              <div
                data-testid="modal-empty-preferences"
                className="p-8 text-center space-y-1.5"
              >
                <p className="text-sm font-semibold text-slate-700">
                  لم يقم هذا الطبيب بتسجيل أي رغبات حتى الآن.
                </p>
                <p className="text-xs text-slate-500">
                  ستظهر قائمة اختياراته المرتبة هنا تلقائياً فور قيامه بالحفظ من بوابة الطبيب.
                </p>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-sm">
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="px-3.5 py-2 font-semibold w-16">التسلسل</th>
                      <th className="px-3.5 py-2 font-semibold">الاختصاص</th>
                      <th className="px-3.5 py-2 font-semibold w-24">المقاعد</th>
                      <th className="px-3.5 py-2 font-semibold w-40">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr
                        key={`${row.rank}_${row.specialtyId}`}
                        data-testid={row.isMatched ? 'modal-matched-preference-row' : undefined}
                        className={
                          row.isMatched
                            ? 'bg-emerald-50/80'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-3.5 py-2.5 font-mono-tabular font-bold text-slate-700">
                          #{row.rank}
                        </td>
                        <td
                          className={`px-3.5 py-2.5 font-semibold ${
                            row.isMatched ? 'text-emerald-950' : 'text-slate-900'
                          }`}
                        >
                          {row.specialtyName}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono-tabular text-slate-600">
                          {row.seats}
                        </td>
                        <td className="px-3.5 py-2.5">
                          {row.isMatched ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900 whitespace-nowrap">
                              <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                              <span>مقبول في هذه الرغبة</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={handleCopyPreferences}
            data-testid="copy-doctor-preferences-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span className="text-emerald-800">تم نسخ قائمة الرغبات</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>نسخ قائمة الرغبات</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            data-testid="close-doctor-preferences-modal"
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
