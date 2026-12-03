import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Save,
  LogOut,
  GripVertical,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Search,
  RotateCcw,
} from 'lucide-react';
import {
  AllocationResult,
  Doctor,
  Specialty,
  SystemSettings,
} from '../types/allocation';

interface DoctorPortalViewProps {
  doctors: Doctor[];
  specialties: Specialty[];
  allocation: AllocationResult;
  settings: SystemSettings;
  loggedInDoctorId: string | null;
  onLoginDoctor: (doctorId: string) => void;
  onLogoutDoctor: () => void;
  onSavePreferences: (doctorId: string, preferences: string[]) => void;
}

export const DoctorPortalView: React.FC<DoctorPortalViewProps> = ({
  doctors,
  specialties,
  allocation,
  settings,
  loggedInDoctorId,
  onLoginDoctor,
  onLogoutDoctor,
  onSavePreferences,
}) => {
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const currentDoctor = useMemo(
    () => doctors.find((d) => d.id === loggedInDoctorId) || null,
    [doctors, loggedInDoctorId]
  );

  const [draftPreferences, setDraftPreferences] = useState<string[]>([]);
  const [specSearch, setSpecSearch] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  useEffect(() => {
    if (currentDoctor) {
      setDraftPreferences([...currentDoctor.preferences]);
      setSaveBanner(null);
    }
  }, [currentDoctor?.id, currentDoctor?.preferences]);

  const specialtyMap = useMemo(
    () => new Map(specialties.map((s) => [s.id, s])),
    [specialties]
  );

  const canEdit = settings.submissionOpen && !settings.isFinalized;

  const hasUnsavedChanges = useMemo(() => {
    if (!currentDoctor) return false;
    if (draftPreferences.length !== currentDoctor.preferences.length) return true;
    return draftPreferences.some((id, idx) => id !== currentDoctor.preferences[idx]);
  }, [currentDoctor, draftPreferences]);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const uname = usernameInput.trim().toLowerCase();
    const pwd = passwordInput.trim();
    if (!uname || !pwd) {
      setLoginError('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }
    const found = doctors.find(
      (d) => d.username.toLowerCase() === uname && d.password === pwd
    );
    if (!found) {
      setLoginError('اسم المستخدم أو كلمة المرور غير صحيحة.');
      return;
    }
    onLoginDoctor(found.id);
    setUsernameInput('');
    setPasswordInput('');
  };

  const handleQuickDemoLogin = (seqNumber: number) => {
    const doc = doctors.find((d) => d.seq === seqNumber) || doctors[0];
    if (doc) {
      setLoginError(null);
      onLoginDoctor(doc.id);
    }
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const target = index + direction;
    if (target < 0 || target >= draftPreferences.length) return;
    const next = [...draftPreferences];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setDraftPreferences(next);
    setSaveBanner(null);
  };

  const handleRemovePref = (specId: string) => {
    if (!canEdit) return;
    setDraftPreferences((prev) => prev.filter((id) => id !== specId));
    setSaveBanner(null);
  };

  const handleAddPref = (specId: string) => {
    if (!canEdit) return;
    setDraftPreferences((prev) => (prev.includes(specId) ? prev : [...prev, specId]));
    setSaveBanner(null);
  };

  const handleDrop = (targetIdx: number) => {
    if (!canEdit || dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const next = [...draftPreferences];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIdx, 0, moved);
    setDraftPreferences(next);
    setDragIndex(null);
    setDragOverIndex(null);
    setSaveBanner(null);
  };

  const handleSave = () => {
    if (!currentDoctor || !canEdit) return;
    onSavePreferences(currentDoctor.id, draftPreferences);
    setSaveBanner(
      'تم حفظ ترتيب رغباتك وإعادة احتساب التوزيع الإلكتروني العام بنجاح.'
    );
  };

  if (!currentDoctor) {
    const sampleFirst = doctors.find((d) => d.seq === 1) || doctors[0];
    const sampleTie = doctors.find((d) => d.seq === 4);

    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="border-b border-slate-100 pb-4">
            <p className="text-xs font-medium text-teal-700">دائرة صحة كركوك</p>
            <h1 className="font-display mt-1 text-xl font-bold text-slate-900">
              بوابة دخول الطبيب المتقدم
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              أدخل اسم المستخدم وكلمة المرور الفردية المسلمة من شعبة التدريب والتطوير لترتيب
              رغبات الاختصاصات.
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="doctor-username"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                اسم المستخدم
              </label>
              <input
                id="doctor-username"
                type="text"
                dir="ltr"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="doc001"
                autoComplete="username"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="doctor-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="doctor-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="KRK-XXXXXX"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 pl-10 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              تسجيل الدخول لبوابة الرغبات
            </button>
          </form>

          {/* Quick Test Accounts */}
          {(sampleFirst || sampleTie) && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500 mb-2.5">
                دخول سريع للمعاينة والاختبار:
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                {sampleFirst && (
                  <button
                    type="button"
                    onClick={() => handleQuickDemoLogin(sampleFirst.seq)}
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    حساب {sampleFirst.username} (التسلسل {sampleFirst.seq})
                  </button>
                )}
                {sampleTie && (
                  <button
                    type="button"
                    onClick={() => handleQuickDemoLogin(sampleTie.seq)}
                    className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    حساب {sampleTie.username} (التسلسل {sampleTie.seq})
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const doctorAlloc = allocation.byDoctorId[currentDoctor.id];

  const availableSpecialties = specialties.filter((spec) => {
    const q = specSearch.trim().toLowerCase();
    if (!q) return true;
    return spec.name.toLowerCase().includes(q) || String(spec.order).includes(q);
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Doctor Identity Header (Locked Fields) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>بيانات الطبيب الأساسية مقفلة إدارياً وغير قابلة للتعديل</span>
            </div>
            <h1 className="font-display mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              {currentDoctor.fullName}
            </h1>
          </div>

          <button
            type="button"
            onClick={onLogoutDoctor}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <p className="text-[11px] font-medium text-slate-500">التسلسل</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
              #{currentDoctor.seq}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">المعدل التراكمي (مقفل)</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-teal-800">
              {Number(currentDoctor.gpa.toFixed(5))}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">الجنس</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900">{currentDoctor.gender}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">محل الاشتغال</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
              {currentDoctor.workplace}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">السكن</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
              {currentDoctor.residence}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">الترشيح التلقائي الحالي</p>
            <p className="mt-0.5 text-sm font-bold">
              {doctorAlloc?.status === 'accepted' ? (
                <span className="text-teal-700">
                  {doctorAlloc.specialtyName} (رغبة #{doctorAlloc.matchedChoiceRank})
                </span>
              ) : doctorAlloc?.status === 'tie_pending' ? (
                <span className="text-amber-700">معلق لكسر التعادل</span>
              ) : (
                <span className="text-slate-600">احتياط / غير مقبول حالياً</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Submission Status Banner */}
      {!canEdit && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <Lock className="h-5 w-5 shrink-0 text-amber-700" />
          <span>
            {settings.isFinalized
              ? 'تم اعتماد النتائج نهائياً من قبل الإدارة — التعديل مقفل حالياً.'
              : 'نافذة تعديل الرغبات مغلقة مؤقتاً من قبل الإدارة — يمكنك الاطلاع على رغباتك فقط.'}
          </span>
        </div>
      )}

      {saveBanner && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-950"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
          <span>{saveBanner}</span>
        </div>
      )}

      {/* Dual-Pane Preference Manager */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Ranked Preferences Pane */}
        <section className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                قائمة رغباتك المرتبة ({draftPreferences.length})
              </h2>
              <p className="text-xs text-slate-500">
                اسحب وأفلت البطاقات أو استخدم أزرار الصعود والنزول لترتيب أولوية اختصاصاتك.
              </p>
            </div>
            {hasUnsavedChanges && (
              <span className="text-xs font-semibold text-amber-700">
                تغييرات غير محفوظة
              </span>
            )}
          </div>

          <div className="flex-1 p-4 space-y-2">
            {draftPreferences.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  لم تقم بإضافة أي رغبات بعد.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  اختر الاختصاصات من القائمة المجاورة لإضافتها وترتيبها حسب الأولوية.
                </p>
              </div>
            ) : (
              draftPreferences.map((specId, idx) => {
                const spec = specialtyMap.get(specId);
                if (!spec) return null;
                const isDragging = dragIndex === idx;
                const isDragOver = dragOverIndex === idx && dragIndex !== idx;
                const isCurrentMatched =
                  doctorAlloc?.status === 'accepted' && doctorAlloc.specialtyId === specId;

                return (
                  <div
                    key={specId}
                    draggable={canEdit}
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => {
                      if (!canEdit) return;
                      e.preventDefault();
                      setDragOverIndex(idx);
                    }}
                    onDragLeave={() => setDragOverIndex(null)}
                    onDrop={() => handleDrop(idx)}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition-colors ${
                      isDragging
                        ? 'border-teal-600 bg-teal-50/70 opacity-60'
                        : isDragOver
                          ? 'border-teal-700 bg-teal-50'
                          : isCurrentMatched
                            ? 'border-teal-300 bg-teal-50/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {canEdit && (
                        <GripVertical
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 cursor-grab text-slate-400"
                        />
                      )}
                      <span className="font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {spec.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          المقاعد: <span className="font-mono-tabular">{spec.seats}</span>
                          {spec.seats === 0 && ' · لا توجد مقاعد شاغرة'}
                          {isCurrentMatched && ' · الترشيح الحالي'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!canEdit || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`تحريك ${spec.name} للأعلى`}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit || idx === draftPreferences.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`تحريك ${spec.name} للأسفل`}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleRemovePref(specId)}
                        aria-label={`حذف ${spec.name} من الرغبات`}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-35"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
            <button
              type="button"
              disabled={!canEdit || !hasUnsavedChanges}
              onClick={() => {
                setDraftPreferences([...currentDoctor.preferences]);
                setSaveBanner(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>تراجع</span>
            </button>

            <button
              type="button"
              disabled={!canEdit}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-40"
            >
              <Save className="h-4 w-4" />
              <span>حفظ الرغبات وإعادة التوزيع</span>
            </button>
          </div>
        </section>

        {/* Available Specialties Pool */}
        <section className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                الاختصاصات المتاحة (32)
              </h2>
              <p className="text-xs text-slate-500">
                انقر على زر الإضافة لإدراج الاختصاص في قائمة رغباتك.
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="doctor-spec-search" className="sr-only">
                بحث في الاختصاصات
              </label>
              <input
                id="doctor-spec-search"
                type="search"
                value={specSearch}
                onChange={(e) => setSpecSearch(e.target.value)}
                placeholder="ابحث عن اختصاص..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
            {availableSpecialties.map((spec) => {
              const isAdded = draftPreferences.includes(spec.id);
              return (
                <div
                  key={spec.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      <span className="font-mono-tabular text-xs text-slate-400 ml-1.5">
                        {String(spec.order).padStart(2, '0')}
                      </span>
                      {spec.name}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {spec.seats === 0 ? '0 مقعد (للعرض فقط)' : `${spec.seats} مقعد`}
                    </p>
                  </div>

                  {isAdded ? (
                    <span className="text-xs font-semibold text-teal-700 whitespace-nowrap shrink-0">
                      مضاف (#{draftPreferences.indexOf(spec.id) + 1})
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleAddPref(spec.id)}
                      aria-label={`إضافة ${spec.name} للرغبات`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
