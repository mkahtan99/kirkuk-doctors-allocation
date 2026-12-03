import React, { useState } from 'react';
import { X, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Doctor, Specialty } from '../types/allocation';
import { parseDoctorsFromJsonInput } from '../utils/importExport';

interface JsonPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialties: Specialty[];
  onImportDoctors: (doctors: Doctor[]) => void;
}

const SAMPLE_SCHEMA = `[
  {
    "seq": 1,
    "fullName": "د. أحمد قحطان البياتي",
    "gpa": 93.45,
    "gender": "ذكر",
    "residence": "كركوك — المركز",
    "workplace": "مستشفى كركوك التعليمي",
    "notes": "الدور الأول",
    "preferences": ["الباطنية", "الأشعة التشخيصية"]
  }
]`;

export const JsonPasteModal: React.FC<JsonPasteModalProps> = ({
  isOpen,
  onClose,
  specialties,
  onImportDoctors,
}) => {
  const [rawText, setRawText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewDocs, setPreviewDocs] = useState<Doctor[] | null>(null);

  if (!isOpen) return null;

  const handleValidate = () => {
    setErrorMsg(null);
    setPreviewDocs(null);
    try {
      const parsedJson = JSON.parse(rawText);
      const doctors = parseDoctorsFromJsonInput(parsedJson, specialties);
      setPreviewDocs(doctors);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر قراءة نص JSON. تأكد من سلامة التنسيق.'
      );
    }
  };

  const handleConfirm = () => {
    if (!previewDocs) return;
    onImportDoctors(previewDocs);
    setRawText('');
    setPreviewDocs(null);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="json-modal-title" className="font-display text-lg font-bold text-slate-900">
            استيراد / لصق مصفوفة الأطباء (JSON)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة استيراد JSON"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <p className="text-sm text-slate-600 leading-relaxed">
            الصق مصفوفة JSON للأطباء (مثلاً مصفوفة الـ 143 طبيباً). يدعم النظام المفاتيح العربية
            والإنجليزية (التسلسل، الاسم الكامل، المعدل، الجنس، السكن، محل الاشتغال، الملاحظات،
            الرغبات) ويقوم بتوليد أسماء المستخدمين وكلمات المرور تلقائياً لأي سجل لا يحتوي عليها.
          </p>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="json-paste-input" className="text-xs font-semibold text-slate-700">
                محتوى مصفوفة JSON
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_SCHEMA);
                  setErrorMsg(null);
                  setPreviewDocs(null);
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                إدراج مثال توضيحي
              </button>
            </div>
            <textarea
              id="json-paste-input"
              dir="ltr"
              rows={9}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setPreviewDocs(null);
              }}
              placeholder='[{"seq": 1, "fullName": "د. ...", "gpa": 92.5, ...}]'
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {previewDocs && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold">
                  تم التحقق بنجاح من {previewDocs.length} سجل طبيب جاهز للاستيراد.
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  أول سجل: {previewDocs[0].fullName} — المعدل{' '}
                  <span className="font-mono-tabular">{Number(previewDocs[0].gpa.toFixed(5))}</span>
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={handleValidate}
            disabled={!rawText.trim()}
            className="rounded-lg border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-40"
          >
            فحص ومعاينة البيانات
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!previewDocs}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-40"
          >
            <Upload className="h-4 w-4" />
            <span>اعتماد الاستيراد وإعادة التوزيع</span>
          </button>
        </div>
      </div>
    </div>
  );
};
