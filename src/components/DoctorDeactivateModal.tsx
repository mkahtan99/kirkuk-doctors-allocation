import React, { useEffect, useState } from 'react';
import { AlertTriangle, UserCheck, UserX, X } from 'lucide-react';
import { Doctor, DoctorAllocation } from '../types/allocation';

export interface DoctorStatusModalTarget {
  doctor: Doctor;
  action: 'deactivate' | 'reactivate';
  allocation?: DoctorAllocation;
}

interface DoctorDeactivateModalProps {
  target: DoctorStatusModalTarget | null;
  onClose: () => void;
  onConfirm: (
    doctorId: string,
    nextIsActive: boolean,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const DoctorDeactivateModal: React.FC<DoctorDeactivateModalProps> = ({
  target,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setReason('');
    setError(null);
    setIsSubmitting(false);
  }, [target]);

  if (!target) return null;

  const isDeactivate = target.action === 'deactivate';
  const { doctor, allocation } = target;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await onConfirm(doctor.id, !isDeactivate, reason.trim());
      if (!res.ok) {
        setError(res.error ?? 'تعذر تحديث حالة حساب الطبيب. حاول مرة أخرى.');
        return;
      }
      onClose();
    } catch {
      setError('حدث خطأ غير متوقع أثناء تحديث حالة الحساب.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-status-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isDeactivate
              ? 'border-red-200 bg-red-50/70'
              : 'border-emerald-200 bg-emerald-50/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isDeactivate
                  ? 'bg-red-100 text-red-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isDeactivate ? (
                <UserX className="h-5 w-5" />
              ) : (
                <UserCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="doctor-status-modal-title"
                className={`font-display text-base font-bold ${
                  isDeactivate ? 'text-red-950' : 'text-emerald-950'
                }`}
              >
                {isDeactivate ? 'تأكيد إلغاء تفعيل حساب الطبيب' : 'تأكيد إعادة تفعيل حساب الطبيب'}
              </h2>
              <p className="text-xs text-slate-600">
                {isDeactivate
                  ? 'تحديث آمن بدون حذف السجل من قاعدة البيانات'
                  : 'استعادة الحساب فوراً إلى النظام والمفاضلة التلقائية'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة التأكيد"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-white/70 hover:text-slate-900 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Doctor Info Summary */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm text-slate-900">{doctor.fullName}</span>
              <span className="font-mono-tabular rounded border border-slate-200 bg-white px-2 py-0.5 font-bold text-teal-800">
                المعدل: {Number(doctor.gpa.toFixed(5))}
              </span>
            </div>
            <p className="text-slate-600">
              محل الاشتغال: {doctor.workplace} · السكن: {doctor.residence}
            </p>
            {isDeactivate && allocation?.status === 'accepted' && allocation.specialtyName && (
              <p className="font-semibold text-amber-800">
                الترشيح الحالي: {allocation.specialtyName} (رغبة #{allocation.matchedChoiceRank}) — سيُحرَّر هذا المقعد فوراً لصاحب المعدل المستحق التالي.
              </p>
            )}
            {!isDeactivate && doctor.deactivatedReason && (
              <p className="text-red-800">
                سبب الإلغاء السابق: <span className="font-semibold">{doctor.deactivatedReason}</span>
              </p>
            )}
          </div>

          {isDeactivate ? (
            <>
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 leading-relaxed">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">تنبيه مهم قبل الإجراء:</p>
                  <p>
                    سيتم استبعاد الطبيب تماماً من خوارزمية التوزيع والمفاضلة، وتحرير أي مقعد يشغله
                    حالياً لإعادة توزيعه تلقائياً، وإخفاء اسمه من بوابة الدخول والنتائج الحية وتصدير
                    Excel، مع تسجيل خروجه الفوري إن كان متصلاً. يبقى سجله محفوظاً ويمكن إعادة تفعيله
                    في أي وقت.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="deactivate-doctor-reason"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  سبب إلغاء التفعيل (اختياري)
                </label>
                <textarea
                  id="deactivate-doctor-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="مثال: انسحاب خطي، نقل خارج الدائرة، عدم شمول بالتوزيع..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 leading-relaxed">
              سيعود الطبيب فوراً إلى قائمة الأطباء النشطين، ويُعاد إدراجه في خوارزمية المفاضلة
              والتوزيع التلقائي وفي بوابة دخول الطبيب والنتائج الحية وتقارير Excel حسب معدله
              التراكمي ورغباته المحفوظة.
            </div>
          )}

          {error && (
            <div
              role="alert"
              data-testid="doctor-status-modal-error"
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="confirm-doctor-status-btn"
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                isDeactivate
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isDeactivate ? (
                <UserX className="h-3.5 w-3.5" />
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              <span>
                {isSubmitting
                  ? 'جارٍ الحفظ والتحديث...'
                  : isDeactivate
                    ? 'تأكيد إلغاء تفعيل الحساب'
                    : 'تأكيد إعادة تفعيل الحساب'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
