import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  RotateCcw,
  X,
} from 'lucide-react';
import { TrialSeatsSummary } from '../utils/trialSeatsMode';

export type TrialModalAction = 'revert' | 'approve' | null;

interface TrialSeatsModalProps {
  action: TrialModalAction;
  summary: TrialSeatsSummary;
  onClose: () => void;
  onConfirm: (action: 'revert' | 'approve') => Promise<{ ok: boolean; error?: string }>;
}

export const TrialSeatsModal: React.FC<TrialSeatsModalProps> = ({
  action,
  summary,
  onClose,
  onConfirm,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!action) return;
    setIsSubmitting(false);
    setError(null);
  }, [action]);

  if (!action) return null;

  const isRevert = action === 'revert';

  const handleConfirm = async () => {
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await onConfirm(action);
      if (!res.ok) {
        setError(res.error ?? 'تعذر إتمام العملية في قاعدة البيانات. حاول مرة أخرى.');
        return;
      }
      onClose();
    } catch {
      setError('حدث خطأ غير متوقع أثناء تنفيذ العملية.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trial-seats-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isRevert
              ? 'border-amber-200 bg-amber-50/80'
              : 'border-emerald-200 bg-emerald-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isRevert
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isRevert ? (
                <RotateCcw className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="trial-seats-modal-title"
                className={`font-display text-base font-bold ${
                  isRevert ? 'text-amber-950' : 'text-emerald-950'
                }`}
              >
                {isRevert
                  ? 'إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية'
                  : 'اعتماد التعديل التجريبي للمقاعد نهائياً'}
              </h2>
              <p className="text-xs text-slate-600">
                {isRevert
                  ? 'إرجاع جميع الاختصاصات إلى أعداد المقاعد المحفوظة قبل التجربة'
                  : 'تثبيت أعداد المقاعد الحالية كأعداد رسمية معتمدة في النظام'}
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

        {/* Content */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-medium text-slate-500">المقاعد الأصلية</p>
              <p className="font-mono-tabular mt-0.5 text-base font-bold text-slate-900">
                {summary.totalOriginalSeats}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-medium text-slate-500">المقاعد التجريبية</p>
              <p className="font-mono-tabular mt-0.5 text-base font-bold text-teal-800">
                {summary.totalCurrentSeats}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[11px] font-medium text-slate-500">الاختصاصات المعدّلة</p>
              <p className="font-mono-tabular mt-0.5 text-base font-bold text-amber-800">
                {summary.changedCount}
              </p>
            </div>
          </div>

          {/* Diff list */}
          {summary.diffs.length > 0 ? (
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
                <FlaskConical className="h-3.5 w-3.5 text-amber-700" />
                <span>
                  {isRevert
                    ? 'التعديلات التي سيتم التراجع عنها وإرجاعها للأصل:'
                    : 'التعديلات التي سيتم اعتمادها رسمياً:'}
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                {summary.diffs.map((item) => (
                  <div
                    key={item.specialtyId}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-900">{item.name}</span>
                    <div className="flex items-center gap-2 font-mono-tabular">
                      {isRevert ? (
                        <>
                          <span className="text-slate-500 line-through">{item.currentSeats}</span>
                          <span className="text-slate-400">←</span>
                          <span className="font-bold text-slate-900">{item.originalSeats}</span>
                        </>
                      ) : (
                        <>
                          <span className="text-slate-500">{item.originalSeats}</span>
                          <span className="text-slate-400">←</span>
                          <span className="font-bold text-teal-800">{item.currentSeats}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              item.delta > 0
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {item.delta > 0 ? `+${item.delta}` : item.delta}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              لم يتم إجراء أي تغيير على أعداد المقاعد خلال جلسة التجربة الحالية.
            </p>
          )}

          <p
            className={`rounded-lg border p-3 text-xs leading-relaxed ${
              isRevert
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950'
            }`}
          >
            {isRevert
              ? 'سيتم استرجاع جميع أعداد المقاعد الأصلية فوراً في Firestore وإغلاق الوضع التجريبي وحذف النسخة الاحتياطية المؤقتة، وتحديث النتائج الحية للجميع مع توثيق العملية في سجل التدقيق.'
              : 'سيتم تثبيت أعداد المقاعد الحالية كأعداد رسمية نهائية وإغلاق الوضع التجريبي وحذف النسخة الاحتياطية المؤقتة وتوثيق الاعتماد في سجل التدقيق.'}
          </p>

          {error && (
            <div
              role="alert"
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
              تراجع
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              data-testid={
                isRevert ? 'confirm-trial-revert-btn' : 'confirm-trial-approve-btn'
              }
              onClick={handleConfirm}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                isRevert
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isRevert ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>
                {isSubmitting
                  ? 'جارٍ التنفيذ والتحديث...'
                  : isRevert
                    ? 'تأكيد استرجاع المقاعد الأصلية'
                    : 'تأكيد الاعتماد النهائي'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
