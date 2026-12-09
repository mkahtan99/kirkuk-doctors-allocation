import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Copy,
  FileCheck2,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import {
  buildWhatsAppReceiptText,
  buildWhatsAppShareUrl,
  formatExactGpa,
  SubmissionReceiptData,
} from '../utils/doctorPortalEnhancements';

interface SubmissionReceiptModalProps {
  receipt: SubmissionReceiptData | null;
  onClose: () => void;
}

export const SubmissionReceiptModal: React.FC<SubmissionReceiptModalProps> = ({
  receipt,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    setCopied(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, onClose]);

  if (!receipt || typeof document === 'undefined') return null;

  const whatsappUrl = buildWhatsAppShareUrl(receipt);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppReceiptText(receipt));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-receipt-title"
      data-testid="submission-receipt-modal"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-[1px] print:static print:inset-auto print:block print:overflow-visible print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="print-container flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:block print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Non-printable Action Bar */}
        <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2 text-emerald-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <FileCheck2 className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="submission-receipt-title"
                className="font-display text-sm sm:text-base font-bold text-slate-900"
              >
                إيصال تأكيد التقديم الرسمي
              </h2>
              <p className="text-[11px] text-slate-500">
                يمكنك طباعة الإيصال أو حفظه كملف PDF أو مشاركة نسخة عبر واتساب
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الإيصال"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Official RTL Receipt Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 print:overflow-visible print:p-6 space-y-5">
          {/* Official Header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b-2 border-slate-900 pb-5">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white print:border print:border-teal-800"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                  <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5V3z" />
                </svg>
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  وزارة الصحة · دائرة صحة كركوك
                </p>
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  إيصال تأكيد تقديم رغبات الاختصاصات الطبية
                </h3>
                <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>تم استلام وحفظ استمارة الرغبات إلكترونياً بنجاح</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-right sm:text-left shrink-0 print:border-slate-300 print:bg-slate-50">
              <p className="text-[11px] font-medium text-teal-800 print:text-slate-600">
                الرمز المرجعي للإيصال
              </p>
              <p
                dir="ltr"
                data-testid="receipt-reference-code"
                className="font-mono-tabular mt-0.5 text-sm sm:text-base font-bold tracking-wide text-slate-900"
              >
                {receipt.referenceCode}
              </p>
            </div>
          </div>

          {/* Doctor Core Metadata Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 print:grid-cols-4 print:bg-white">
            <div className="sm:col-span-2 lg:col-span-2">
              <p className="text-[11px] font-medium text-slate-500">اسم الطبيب الكامل</p>
              <p
                data-testid="receipt-doctor-name"
                className="mt-0.5 text-sm sm:text-base font-bold text-slate-900"
              >
                {receipt.doctorName}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">المعدل التراكمي</p>
              <p
                data-testid="receipt-doctor-gpa"
                className="font-mono-tabular mt-0.5 text-sm sm:text-base font-bold text-teal-800"
              >
                {formatExactGpa(receipt.gpa)}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">التسلسل العام</p>
              <p
                data-testid="receipt-doctor-rank"
                className="font-mono-tabular mt-0.5 text-sm sm:text-base font-bold text-slate-900"
              >
                #{receipt.dynamicRank}
              </p>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <p className="text-[11px] font-medium text-slate-500">تاريخ ووقت الحفظ الدقيق</p>
              <p
                data-testid="receipt-saved-at"
                className="font-mono-tabular mt-0.5 text-xs sm:text-sm font-semibold text-slate-800"
              >
                {receipt.savedAtFormatted}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">محل الاشتغال</p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-800 truncate">
                {receipt.workplace || '—'}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-500">عدد الرغبات المحفوظة</p>
              <p className="font-mono-tabular mt-0.5 text-xs sm:text-sm font-bold text-slate-900">
                {receipt.preferences.length} رغبة
              </p>
            </div>
          </div>

          {/* Ordered Preferences Table */}
          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-slate-900">
                القائمة الكاملة للرغبات المرتبة حسب الأولوية
              </h4>
              <span className="text-[11px] font-medium text-slate-500">
                من الرغبة الأولى (#1) إلى الرغبة الأخيرة (#{receipt.preferences.length})
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                    <th className="w-16 px-3.5 py-2.5 text-center">الأولوية</th>
                    <th className="px-3.5 py-2.5">الاختصاص الطبي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {receipt.preferences.map((item) => (
                    <tr key={`${item.rank}-${item.specialtyId}`} className="bg-white">
                      <td className="px-3.5 py-2 text-center">
                        <span className="font-mono-tabular inline-flex h-6 min-w-[28px] items-center justify-center rounded-md bg-slate-900 px-1.5 text-xs font-bold text-white print:border print:border-slate-800 print:bg-white print:text-slate-900">
                          {item.rank}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 font-semibold text-slate-900">
                        {item.specialtyName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Official Footer Note */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600 print:bg-white">
            يُعد هذا الإيصال وثيقة تأكيد إلكترونية لحفظ ترتيب الرغبات في النظام بتاريخ ووقت الحفظ
            المذكورين أعلاه. في حال تعديل الرغبات لاحقاً قبل إغلاق التقديم، يُعتمد آخر حفظ مسجّل في
            قاعدة البيانات تلقائياً.
          </div>
        </div>

        {/* Non-printable Primary Actions Footer */}
        <div className="no-print shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="receipt-print-button"
              onClick={() => window.print()}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة / حفظ PDF</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="receipt-whatsapp-link"
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              <Share2 className="h-4 w-4" />
              <span>مشاركة نسخة عبر واتساب</span>
            </a>

            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
