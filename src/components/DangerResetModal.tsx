import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  CONFIRM_WIPE_PHRASE,
  DANGER_RESET_OPTIONS,
  DangerResetMode,
  isConfirmPhraseMatch,
} from '../utils/dangerZone';

interface DangerResetModalProps {
  mode: DangerResetMode | null;
  onClose: () => void;
  onVerifyAdminPassword: (enteredPassword: string) => Promise<boolean>;
  onConfirmReset: (mode: DangerResetMode) => Promise<{ ok: boolean; message: string }>;
}

export const DangerResetModal: React.FC<DangerResetModalProps> = ({
  mode,
  onClose,
  onVerifyAdminPassword,
  onConfirmReset,
}) => {
  const [confirmationInput, setConfirmationInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setConfirmationInput('');
    setErrorMsg(null);
    setIsSubmitting(false);
  }, [mode]);

  if (!mode) return null;

  const option = DANGER_RESET_OPTIONS[mode];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const raw = confirmationInput.trim();
    if (!raw) {
      setErrorMsg(
        `يرجى إدخال كلمة مرور الإدارة أو كتابة عبارة "${CONFIRM_WIPE_PHRASE}" للمتابعة.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const phraseMatched = isConfirmPhraseMatch(raw);
      const passwordMatched = phraseMatched
        ? true
        : await onVerifyAdminPassword(raw);

      if (!passwordMatched) {
        setErrorMsg(
          `كلمة مرور الإدارة أو عبارة التأكيد غير صحيحة. اكتب "${CONFIRM_WIPE_PHRASE}" أو أدخل كلمة مرور الإدارة المعتمدة.`
        );
        return;
      }

      const result = await onConfirmReset(mode);
      if (result.ok) {
        setConfirmationInput('');
        onClose();
      } else {
        setErrorMsg(result.message);
      }
    } catch {
      setErrorMsg('تعذر إتمام عملية إعادة الضبط في قاعدة البيانات. حاول مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="danger-reset-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-red-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-red-100 bg-red-50 px-5 py-4">
          <div className="flex items-center gap-2.5 text-red-900">
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-700" />
            <h2
              id="danger-reset-modal-title"
              className="font-display text-base font-bold"
            >
              تأكيد إجراء المسح — منطقة خطرة
            </h2>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="إغلاق نافذة تأكيد المسح"
            className="rounded-lg p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-slate-900">
              العملية المختارة: {option.title}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              {option.description}
            </p>
            <p className="text-[11px] font-medium text-teal-800 pt-1">
              {option.preservesNotice}
            </p>
          </div>

          <div>
            <label
              htmlFor="danger-confirm-input"
              className="block text-xs font-bold text-slate-800 mb-1.5"
            >
              للتحقق ومنع المسح بالخطأ، أدخل كلمة مرور الإدارة أو اكتب عبارة:{' '}
              <span className="rounded bg-red-50 px-1.5 py-0.5 font-bold text-red-800 border border-red-200">
                {CONFIRM_WIPE_PHRASE}
              </span>
            </label>
            <input
              id="danger-confirm-input"
              type="text"
              autoFocus
              value={confirmationInput}
              onChange={(e) => {
                setConfirmationInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={`اكتب "${CONFIRM_WIPE_PHRASE}" أو كلمة مرور الإدارة`}
              disabled={isSubmitting}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting || confirmationInput.trim().length === 0}
              className="rounded-lg bg-red-700 px-5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-45"
            >
              {isSubmitting ? 'جارٍ التنفيذ في Firestore...' : 'تأكيد وتنفيذ العملية'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
