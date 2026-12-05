import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import { Doctor, DoctorGender, Specialty } from '../types/allocation';
import { generateUniquePassword } from '../utils/importExport';

interface DoctorEditModalProps {
  isOpen: boolean;
  doctor: Doctor | null;
  nextSeq: number;
  specialties: Specialty[];
  onClose: () => void;
  onSave: (doctor: Doctor, isNew: boolean) => void;
}

export const DoctorEditModal: React.FC<DoctorEditModalProps> = ({
  isOpen,
  doctor,
  nextSeq,
  specialties,
  onClose,
  onSave,
}) => {
  const isNew = !doctor;

  const [seq, setSeq] = useState(nextSeq);
  const [fullName, setFullName] = useState('');
  const [gpa, setGpa] = useState('80.000');
  const [gender, setGender] = useState<DoctorGender>('ذكر');
  const [residence, setResidence] = useState('كركوك — المركز');
  const [workplace, setWorkplace] = useState('مستشفى كركوك التعليمي');
  const [notes, setNotes] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (doctor) {
      setSeq(doctor.seq);
      setFullName(doctor.fullName);
      setGpa(String(doctor.gpa));
      setGender(doctor.gender);
      setResidence(doctor.residence);
      setWorkplace(doctor.workplace);
      setNotes(doctor.notes);
      setUsername(doctor.username);
      setPassword(doctor.password);
    } else {
      const padded = String(nextSeq).padStart(3, '0');
      setSeq(nextSeq);
      setFullName('');
      setGpa('85.000');
      setGender('ذكر');
      setResidence('كركوك — المركز');
      setWorkplace('مستشفى كركوك التعليمي');
      setNotes('');
      setUsername(`doc${padded}`);
      setPassword(generateUniquePassword(nextSeq));
    }
  }, [isOpen, doctor, nextSeq]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const numGpa = Number(gpa);
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (!cleanName) {
      setError('يرجى إدخال الاسم الكامل للطبيب.');
      return;
    }
    if (!Number.isFinite(numGpa) || numGpa < 0 || numGpa > 100) {
      setError('يرجى إدخال معدل تراكمي صحيح بين 0 و 100.');
      return;
    }
    if (!cleanUser || !cleanPass) {
      setError('اسم المستخدم وكلمة المرور حقول مطلوبة.');
      return;
    }

    const saved: Doctor = {
      id: doctor ? doctor.id : `doc_${Date.now()}`,
      seq: Math.max(1, Math.floor(seq)),
      fullName: cleanName,
      gpa: Math.round(numGpa * 10000) / 10000,
      gender,
      residence: residence.trim() || 'كركوك',
      workplace: workplace.trim() || 'دائرة صحة كركوك',
      notes: notes.trim(),
      username: cleanUser,
      password: cleanPass,
      preferences: doctor
        ? doctor.preferences
        : specialties.filter((s) => s.seats > 0).slice(0, 5).map((s) => s.id),
      isActive: doctor ? doctor.isActive !== false : true,
      deactivatedAt: doctor ? (doctor.deactivatedAt ?? null) : null,
      deactivatedReason: doctor ? (doctor.deactivatedReason ?? '') : '',
    };

    onSave(saved, isNew);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-edit-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="doctor-edit-title" className="font-display text-lg font-bold text-slate-900">
            {isNew ? 'إضافة طبيب جديد' : `تعديل بيانات: ${doctor?.fullName}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة بيانات الطبيب"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-seq" className="block text-xs font-semibold text-slate-700 mb-1">
                التسلسل
              </label>
              <input
                id="edit-seq"
                type="number"
                min={1}
                value={seq}
                onChange={(e) => setSeq(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="edit-name" className="block text-xs font-semibold text-slate-700 mb-1">
                الاسم الكامل
              </label>
              <input
                id="edit-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="د. ..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-gpa" className="block text-xs font-semibold text-slate-700 mb-1">
                المعدل التراكمي
              </label>
              <input
                id="edit-gpa"
                type="number"
                step="0.001"
                min={0}
                max={100}
                dir="ltr"
                value={gpa}
                onChange={(e) => setGpa(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-gender" className="block text-xs font-semibold text-slate-700 mb-1">
                الجنس
              </label>
              <select
                id="edit-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as DoctorGender)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-700 focus:outline-none"
              >
                <option value="ذكر">ذكر</option>
                <option value="أنثى">أنثى</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-residence" className="block text-xs font-semibold text-slate-700 mb-1">
                السكن
              </label>
              <input
                id="edit-residence"
                type="text"
                value={residence}
                onChange={(e) => setResidence(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="edit-workplace" className="block text-xs font-semibold text-slate-700 mb-1">
                محل الاشتغال
              </label>
              <input
                id="edit-workplace"
                type="text"
                value={workplace}
                onChange={(e) => setWorkplace(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                الملاحظات
              </label>
              <input
                id="edit-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-username" className="block text-xs font-semibold text-slate-700 mb-1">
                اسم المستخدم
              </label>
              <input
                id="edit-username"
                type="text"
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="edit-password" className="block text-xs font-semibold text-slate-700 mb-1">
                كلمة المرور
              </label>
              <input
                id="edit-password"
                type="text"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Save className="h-4 w-4" />
              <span>حفظ وإعادة التوزيع</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
