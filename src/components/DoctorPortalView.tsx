import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  Plus,
  Save,
  LogOut,
  GripVertical,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Search,
  RotateCcw,
  ChevronDown,
  X,
  KeyRound,
  FileCheck2,
  Info,
} from 'lucide-react';
import {
  AllocationResult,
  Doctor,
  DoctorDeviceInfo,
  Specialty,
  SystemSettings,
} from '../types/allocation';
import {
  canSubmitDoctorPreferences,
  formatArabicSpecialtiesLabel,
  resolveMinPreferences,
} from '../utils/allocationViews';
import { buildDynamicRankMap, sortDoctorsByGpaDesc } from '../utils/doctorRanking';
import {
  arePreferencesEqual,
  clearDoctorDraft,
  loadDoctorDraft,
  reconcileDoctorPreferencesOnLogin,
  saveDoctorDraft,
} from '../utils/doctorDraft';
import {
  MIN_DOCTOR_PASSWORD_LENGTH,
  validateDoctorPasswordChange,
} from '../utils/doctorPassword';
import {
  DOCTOR_DEACTIVATED_SESSION_NOTICE,
  getActiveDoctors,
  isDoctorActive,
} from '../utils/doctorStatus';
import {
  buildSubmissionReceiptData,
  computeSpecialtyCompetitionStats,
  formatExactGpa,
  movePreferenceByOffset,
  movePreferenceToTop,
  SpecialtyCompetitionLevel,
  SubmissionReceiptData,
} from '../utils/doctorPortalEnhancements';
import { SubmissionReceiptModal } from './SubmissionReceiptModal';
import { isSubmissionEffectivelyOpen } from '../utils/submissionDeadline';

interface DoctorPortalViewProps {
  doctors: Doctor[];
  specialties: Specialty[];
  allocation: AllocationResult;
  settings: SystemSettings;
  loggedInDoctorId: string | null;
  doctorSessionNotice?: string | null;
  previousDeviceLoginWarning?: DoctorDeviceInfo | null;
  onDismissPreviousDeviceWarning?: () => void;
  onClearDoctorSessionNotice?: () => void;
  onLoginDoctor: (doctorId: string, rememberMe?: boolean) => void;
  onLogoutDoctor: () => void;
  onSavePreferences: (
    doctorId: string,
    preferences: string[]
  ) => Promise<{ ok: boolean; error?: string } | boolean | void> | void;
  onChangeDoctorPassword: (
    doctorId: string,
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const normalizeArabicSearch = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

export const DoctorPortalView: React.FC<DoctorPortalViewProps> = ({
  doctors,
  specialties,
  allocation,
  settings,
  loggedInDoctorId,
  doctorSessionNotice,
  previousDeviceLoginWarning,
  onDismissPreviousDeviceWarning,
  onClearDoctorSessionNotice,
  onLoginDoctor,
  onLogoutDoctor,
  onSavePreferences,
  onChangeDoctorPassword,
}) => {
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [doctorQuery, setDoctorQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeDoctors = useMemo(() => getActiveDoctors(doctors), [doctors]);
  const maxAllowedPreferences = Math.max(1, specialties.length);
  const minRequiredPreferences = useMemo(
    () => resolveMinPreferences(settings.minPreferences, maxAllowedPreferences),
    [settings.minPreferences, maxAllowedPreferences]
  );

  const currentDoctor = useMemo(
    () => activeDoctors.find((d) => d.id === loggedInDoctorId) || null,
    [activeDoctors, loggedInDoctorId]
  );

  const sortedDoctors = useMemo(
    () => sortDoctorsByGpaDesc(activeDoctors),
    [activeDoctors]
  );

  const dynamicRankByDoctorId = useMemo(
    () => buildDynamicRankMap(activeDoctors),
    [activeDoctors]
  );

  const selectedDoctor = useMemo(
    () => activeDoctors.find((d) => d.id === selectedDoctorId) || null,
    [activeDoctors, selectedDoctorId]
  );

  const filteredDoctors = useMemo(() => {
    const raw = doctorQuery.trim();
    if (!raw) return sortedDoctors;
    if (selectedDoctor && raw === selectedDoctor.fullName) {
      return sortedDoctors;
    }
    const qNorm = normalizeArabicSearch(raw);
    return sortedDoctors.filter((d) => {
      const nameNorm = normalizeArabicSearch(d.fullName);
      const dynRank = dynamicRankByDoctorId.get(d.id) ?? d.seq;
      return nameNorm.includes(qNorm) || String(dynRank) === raw;
    });
  }, [sortedDoctors, doctorQuery, selectedDoctor, dynamicRankByDoctorId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [draftPreferences, setDraftPreferences] = useState<string[]>([]);
  const [specSearch, setSpecSearch] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState<string | null>(null);

  // Self-service password change modal state
  const [isPwdModalOpen, setIsPwdModalOpen] = useState(false);
  const [currentPwdInput, setCurrentPwdInput] = useState('');
  const [newPwdInput, setNewPwdInput] = useState('');
  const [confirmPwdInput, setConfirmPwdInput] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [pwdChangeError, setPwdChangeError] = useState<string | null>(null);
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);
  const [pwdSuccessBanner, setPwdSuccessBanner] = useState<string | null>(null);

  // Official Submission Confirmation Receipt modal state
  const [activeReceipt, setActiveReceipt] = useState<SubmissionReceiptData | null>(null);
  const [lastSavedReceipt, setLastSavedReceipt] = useState<SubmissionReceiptData | null>(null);

  const loadedDoctorIdRef = useRef<string | null>(null);

  // Load preferences ONLY once when doctor changes/logs in, isolated from background onSnapshot updates
  useEffect(() => {
    if (!currentDoctor) {
      loadedDoctorIdRef.current = null;
      setDraftPreferences([]);
      setRestoredDraftNotice(null);
      setSaveBanner(null);
      setSaveError(null);
      setIsPwdModalOpen(false);
      setPwdSuccessBanner(null);
      setPwdChangeError(null);
      setCurrentPwdInput('');
      setNewPwdInput('');
      setConfirmPwdInput('');
      setActiveReceipt(null);
      setLastSavedReceipt(null);
      return;
    }

    if (loadedDoctorIdRef.current !== currentDoctor.id) {
      loadedDoctorIdRef.current = currentDoctor.id;
      const storedDraft = loadDoctorDraft(currentDoctor.id);
      const reconciled = reconcileDoctorPreferencesOnLogin(
        currentDoctor.preferences,
        storedDraft
      );

      setDraftPreferences(reconciled.preferences);
      setSaveBanner(null);
      setSaveError(null);
      setPwdSuccessBanner(null);
      setActiveReceipt(null);
      setLastSavedReceipt(null);

      if (reconciled.isRestoredFromDraft) {
        setRestoredDraftNotice(
          `تم استرجاع مسودتك غير المحفوظة تلقائياً — أكمل ${formatArabicSpecialtiesLabel(minRequiredPreferences)} على الأقل ثم اضغط حفظ`
        );
      } else {
        setRestoredDraftNotice(null);
      }
    }
  }, [currentDoctor?.id]);

  // Auto-save draft changes to localStorage whenever draftPreferences changes
  useEffect(() => {
    if (!currentDoctor) return;
    if (loadedDoctorIdRef.current !== currentDoctor.id) return;

    if (!arePreferencesEqual(draftPreferences, currentDoctor.preferences)) {
      saveDoctorDraft(currentDoctor.id, draftPreferences);
    } else {
      clearDoctorDraft(currentDoctor.id);
    }
  }, [currentDoctor?.id, draftPreferences]);

  const specialtyMap = useMemo(
    () => new Map(specialties.map((s) => [s.id, s])),
    [specialties]
  );

  const competitionBySpecId = useMemo(
    () =>
      computeSpecialtyCompetitionStats(specialties, activeDoctors, allocation, currentDoctor),
    [specialties, activeDoctors, allocation, currentDoctor]
  );

  const canEdit = isSubmissionEffectivelyOpen(settings);

  const hasUnsavedChanges = useMemo(() => {
    if (!currentDoctor) return false;
    return !arePreferencesEqual(draftPreferences, currentDoctor.preferences);
  }, [currentDoctor, draftPreferences]);

  const handleSelectDoctor = (doc: Doctor) => {
    setSelectedDoctorId(doc.id);
    setDoctorQuery(doc.fullName);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    setLoginError(null);
    onClearDoctorSessionNotice?.();
  };

  const handleClearDoctor = () => {
    setSelectedDoctorId('');
    setDoctorQuery('');
    setHighlightedIndex(-1);
    setLoginError(null);
    setIsDropdownOpen(true);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    onClearDoctorSessionNotice?.();

    // Explicit guard if an inactive doctor attempts to sign in by typing their name
    const typedNorm = normalizeArabicSearch(doctorQuery);
    if (!selectedDoctor && typedNorm) {
      const matchedInactive = doctors.find(
        (d) => !isDoctorActive(d) && normalizeArabicSearch(d.fullName) === typedNorm
      );
      if (matchedInactive) {
        setLoginError(DOCTOR_DEACTIVATED_SESSION_NOTICE);
        return;
      }
    }

    if (!selectedDoctor) {
      setLoginError('يرجى اختيار اسمك من قائمة الأطباء أولاً.');
      return;
    }
    if (!isDoctorActive(selectedDoctor)) {
      setLoginError(DOCTOR_DEACTIVATED_SESSION_NOTICE);
      return;
    }
    const pwd = passwordInput.trim();
    if (!pwd) {
      setLoginError('يرجى إدخال كلمة المرور.');
      return;
    }
    if (selectedDoctor.password !== pwd) {
      setLoginError('كلمة المرور غير صحيحة.');
      return;
    }
    onLoginDoctor(selectedDoctor.id, rememberMe);
    setSelectedDoctorId('');
    setDoctorQuery('');
    setPasswordInput('');
    setIsDropdownOpen(false);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const next = movePreferenceByOffset(draftPreferences, index, direction);
    setDraftPreferences(next);
    setSaveBanner(null);
  };

  const handleMoveToTop = (index: number) => {
    if (!canEdit || index <= 0) return;
    const next = movePreferenceToTop(draftPreferences, index);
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
    setDraftPreferences((prev) =>
      prev.includes(specId) || prev.length >= maxAllowedPreferences
        ? prev
        : [...prev, specId]
    );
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

  const handleOpenSavedReceipt = () => {
    if (!currentDoctor || currentDoctor.preferences.length === 0) return;
    if (
      lastSavedReceipt &&
      lastSavedReceipt.doctorId === currentDoctor.id &&
      arePreferencesEqual(
        lastSavedReceipt.preferences.map((p) => p.specialtyId),
        currentDoctor.preferences
      )
    ) {
      setActiveReceipt(lastSavedReceipt);
      return;
    }
    const receipt = buildSubmissionReceiptData({
      doctor: currentDoctor,
      dynamicRank: dynamicRankByDoctorId.get(currentDoctor.id) ?? currentDoctor.seq,
      preferences: currentDoctor.preferences,
      specialties,
      savedAt: new Date(),
    });
    setLastSavedReceipt(receipt);
    setActiveReceipt(receipt);
  };

  const handleSave = async () => {
    if (
      !currentDoctor ||
      !canEdit ||
      !canSubmitDoctorPreferences(draftPreferences, minRequiredPreferences, maxAllowedPreferences) ||
      isSaving
    ) {
      return;
    }

    setIsSaving(true);
    setSaveBanner(null);
    setSaveError(null);

    const savedPreferencesSnapshot = [...draftPreferences];

    try {
      const res = await onSavePreferences(currentDoctor.id, savedPreferencesSnapshot);
      if (res && typeof res === 'object' && 'ok' in res && !res.ok) {
        setSaveError(res.error || 'تعذر حفظ الرغبات. يرجى المحاولة مرة أخرى.');
        setIsSaving(false);
        return;
      }
      clearDoctorDraft(currentDoctor.id);
      setRestoredDraftNotice(null);
      setSaveBanner(
        'تم حفظ ترتيب رغباتك وإعادة احتساب التوزيع الإلكتروني العام بنجاح.'
      );
      const receipt = buildSubmissionReceiptData({
        doctor: currentDoctor,
        dynamicRank: dynamicRankByDoctorId.get(currentDoctor.id) ?? currentDoctor.seq,
        preferences: savedPreferencesSnapshot,
        specialties,
        savedAt: new Date(),
      });
      setLastSavedReceipt(receipt);
      setActiveReceipt(receipt);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ الرغبات في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevert = () => {
    if (!currentDoctor) return;
    setDraftPreferences([...currentDoctor.preferences]);
    clearDoctorDraft(currentDoctor.id);
    setRestoredDraftNotice(null);
    setSaveBanner(null);
    setSaveError(null);
  };

  const handleOpenPwdModal = () => {
    setCurrentPwdInput('');
    setNewPwdInput('');
    setConfirmPwdInput('');
    setShowCurrentPwd(false);
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setPwdChangeError(null);
    setIsPwdModalOpen(true);
  };

  const handleClosePwdModal = () => {
    if (isUpdatingPwd) return;
    setIsPwdModalOpen(false);
    setPwdChangeError(null);
    setCurrentPwdInput('');
    setNewPwdInput('');
    setConfirmPwdInput('');
  };

  const handleSubmitPwdChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDoctor || isUpdatingPwd) return;

    setPwdChangeError(null);
    const localValidation = validateDoctorPasswordChange({
      currentPassword: currentPwdInput,
      newPassword: newPwdInput,
      confirmPassword: confirmPwdInput,
      storedPassword: currentDoctor.password,
    });
    if (!localValidation.valid) {
      setPwdChangeError(localValidation.error ?? 'يرجى التحقق من الحقول المدخلة.');
      return;
    }

    setIsUpdatingPwd(true);
    try {
      const res = await onChangeDoctorPassword(
        currentDoctor.id,
        currentPwdInput,
        newPwdInput,
        confirmPwdInput
      );
      if (!res.ok) {
        setPwdChangeError(res.error ?? 'تعذر تحديث كلمة المرور. يرجى المحاولة مجدداً.');
        return;
      }

      setIsPwdModalOpen(false);
      setCurrentPwdInput('');
      setNewPwdInput('');
      setConfirmPwdInput('');
      setPwdChangeError(null);
      setPwdSuccessBanner(
        'تم تحديث كلمة المرور الخاصة بك بنجاح وحفظها في قاعدة البيانات.'
      );
    } catch {
      setPwdChangeError(
        'حدث خطأ غير متوقع أثناء تحديث كلمة المرور. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setIsUpdatingPwd(false);
    }
  };

  if (!currentDoctor) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="border-b border-slate-100 pb-4">
            <p className="text-xs font-medium text-teal-700">دائرة صحة كركوك</p>
            <h1 className="font-display mt-1 text-xl font-bold text-slate-900">
              بوابة دخول الطبيب المتقدم
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              اختر اسمك من القائمة وأدخل كلمة المرور الفردية المسلمة من شعبة التدريب والتطوير
              لترتيب رغبات الاختصاصات.
            </p>
          </div>

          {doctorSessionNotice && (
            <div
              role="alert"
              data-testid="doctor-deactivated-notice"
              className="mt-4 flex items-start justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3.5 text-xs font-semibold text-red-900"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
                <span>{doctorSessionNotice}</span>
              </div>
              {onClearDoctorSessionNotice && (
                <button
                  type="button"
                  onClick={onClearDoctorSessionNotice}
                  aria-label="إغلاق التنبيه"
                  className="rounded p-0.5 text-red-700 hover:bg-red-100 shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div ref={dropdownRef} className="relative">
              <label
                htmlFor="doctor-selector"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                اسم الطبيب ({sortedDoctors.length})
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="doctor-selector"
                  type="text"
                  role="combobox"
                  aria-expanded={isDropdownOpen}
                  aria-controls="doctor-listbox"
                  aria-autocomplete="list"
                  value={doctorQuery}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDoctorQuery(val);
                    setIsDropdownOpen(true);
                    setHighlightedIndex(0);
                    if (selectedDoctor && val !== selectedDoctor.fullName) {
                      setSelectedDoctorId('');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setIsDropdownOpen(true);
                      setHighlightedIndex((prev) =>
                        filteredDoctors.length === 0
                          ? -1
                          : Math.min(prev + 1, filteredDoctors.length - 1)
                      );
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedIndex((prev) => Math.max(prev - 1, 0));
                    } else if (e.key === 'Enter' && isDropdownOpen && highlightedIndex >= 0) {
                      const candidate = filteredDoctors[highlightedIndex];
                      if (candidate) {
                        e.preventDefault();
                        handleSelectDoctor(candidate);
                      }
                    } else if (e.key === 'Escape') {
                      setIsDropdownOpen(false);
                    }
                  }}
                  placeholder="ابحث واختر اسمك من القائمة..."
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pr-9 pl-16 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
                <div className="absolute left-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  {(doctorQuery || selectedDoctorId) && (
                    <button
                      type="button"
                      onClick={handleClearDoctor}
                      aria-label="مسح اختيار الطبيب"
                      className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsDropdownOpen((prev) => !prev)}
                    aria-label={isDropdownOpen ? 'إغلاق قائمة الأطباء' : 'فتح قائمة الأطباء'}
                    className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        isDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isDropdownOpen && (
                <ul
                  id="doctor-listbox"
                  role="listbox"
                  aria-label="قائمة الأطباء المتقدمين"
                  className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                >
                  {filteredDoctors.length === 0 ? (
                    <li className="px-3.5 py-3 text-center text-xs text-slate-500">
                      لا يوجد طبيب مطابق لنتيجة البحث.
                    </li>
                  ) : (
                    filteredDoctors.map((doc, idx) => {
                      const isSelected = doc.id === selectedDoctorId;
                      const isHighlighted = idx === highlightedIndex;
                      return (
                        <li key={doc.id} role="none">
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectDoctor(doc)}
                            className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-right text-sm transition-colors ${
                              isSelected
                                ? 'bg-teal-50 font-semibold text-teal-900'
                                : isHighlighted
                                  ? 'bg-slate-100 text-slate-900'
                                  : 'text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{doc.fullName}</span>
                            <span className="font-mono-tabular shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                              #{dynamicRankByDoctorId.get(doc.id) ?? idx + 1}
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              )}
            </div>

            <div>
              <label
                htmlFor="doctor-readonly-gpa"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>المعدل التراكمي</span>
                <span className="text-[11px] font-normal text-slate-400">(للقراءة فقط)</span>
              </label>
              <div className="relative">
                <input
                  id="doctor-readonly-gpa"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  dir="ltr"
                  value={selectedDoctor ? String(Number(selectedDoctor.gpa.toFixed(5))) : ''}
                  placeholder="يظهر تلقائياً عند اختيار اسم الطبيب"
                  className={`w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 pl-9 text-sm font-semibold focus:outline-none cursor-default ${
                    selectedDoctor
                      ? 'font-mono-tabular text-teal-800'
                      : 'text-right text-xs font-normal text-slate-400'
                  }`}
                />
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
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
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setLoginError(null);
                    onClearDoctorSessionNotice?.();
                  }}
                  placeholder="••••••••"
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

            <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100/70 transition-colors">
              <input
                type="checkbox"
                data-testid="doctor-remember-me-checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span className="font-medium">البقاء مسجلاً للدخول على هذا الجهاز</span>
              <span className="mr-auto text-[11px] text-slate-400">(14 يوماً)</span>
            </label>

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
      {previousDeviceLoginWarning && (
        <div
          role="alert"
          data-testid="previous-device-login-warning"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm text-amber-950">
                تنبيه أمني: تم تسجيل الدخول السابق لحسابك من جهاز مختلف
              </p>
              <p className="text-amber-900">
                الجهاز السابق:{' '}
                <span className="font-semibold">{previousDeviceLoginWarning.deviceLabel}</span>
                {' · '}الوقت:{' '}
                <span className="font-mono-tabular font-semibold">
                  {new Date(previousDeviceLoginWarning.loginAt).toLocaleString('ar-IQ')}
                </span>
              </p>
              <p className="text-[11px] text-amber-800">
                إذا لم تكن أنت من قام بالدخول من ذلك الجهاز، يُنصح بتغيير كلمة المرور فوراً لحماية حسابك.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={handleOpenPwdModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>تغيير كلمة المرور الآن</span>
            </button>
            {onDismissPreviousDeviceWarning && (
              <button
                type="button"
                onClick={onDismissPreviousDeviceWarning}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                إغلاق
              </button>
            )}
          </div>
        </div>
      )}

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

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {currentDoctor.preferences.length > 0 && (
              <button
                type="button"
                onClick={handleOpenSavedReceipt}
                data-testid="open-submission-receipt-button"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>إيصال التقديم</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenPwdModal}
              data-testid="open-doctor-password-modal"
              className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>تغيير كلمة المرور</span>
            </button>

            <button
              type="button"
              onClick={onLogoutDoctor}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <p className="text-[11px] font-medium text-slate-500">التسلسل</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
              #{dynamicRankByDoctorId.get(currentDoctor.id) ?? currentDoctor.seq}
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

      {pwdSuccessBanner && (
        <div
          role="status"
          data-testid="doctor-password-success-banner"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-950"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <span>{pwdSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setPwdSuccessBanner(null)}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="إغلاق رسالة النجاح"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {saveBanner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-950"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <span>{saveBanner}</span>
          </div>
          {currentDoctor.preferences.length > 0 && (
            <button
              type="button"
              onClick={handleOpenSavedReceipt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>عرض إيصال التقديم</span>
            </button>
          )}
        </div>
      )}

      {restoredDraftNotice && (
        <div
          role="status"
          data-testid="restored-draft-notice"
          className="flex items-center justify-between gap-3 rounded-xl border border-sky-300 bg-sky-50 p-4 text-sm font-medium text-sky-950"
        >
          <div className="flex items-center gap-2.5">
            <RotateCcw className="h-5 w-5 shrink-0 text-sky-700" />
            <span>{restoredDraftNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRestoredDraftNotice(null)}
            className="rounded-lg p-1 text-sky-700 hover:bg-sky-100"
            aria-label="إغلاق التنبيه"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-950"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
          <span>{saveError}</span>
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
                    className={`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border px-3.5 py-2.5 transition-colors ${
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
                          className="hidden sm:block h-4 w-4 shrink-0 cursor-grab text-slate-400"
                        />
                      )}
                      <span className="font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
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

                    {/* Mobile-First Touch Quick Reorder & Remove Controls */}
                    <div className="flex items-center justify-end gap-1.5 shrink-0 pt-1 border-t border-slate-100 sm:pt-0 sm:border-t-0">
                      <button
                        type="button"
                        disabled={!canEdit || idx === 0}
                        onClick={() => handleMoveToTop(idx)}
                        data-testid={`move-top-${specId}`}
                        aria-label={`نقل ${spec.name} للمرتبة الأولى`}
                        title="نقل سريع للمرتبة الأولى (#1)"
                        className="inline-flex min-h-[36px] items-center justify-center gap-0.5 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 text-xs font-bold text-teal-800 transition-colors hover:bg-teal-100 active:scale-95 disabled:border-slate-200 disabled:bg-white disabled:text-slate-400 disabled:opacity-40"
                      >
                        <ChevronsUp className="h-3.5 w-3.5" />
                        <span className="font-mono-tabular">#1</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        data-testid={`move-up-${specId}`}
                        aria-label={`تحريك ${spec.name} للأعلى`}
                        title="تحريك للأعلى"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit || idx === draftPreferences.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        data-testid={`move-down-${specId}`}
                        aria-label={`تحريك ${spec.name} للأسفل`}
                        title="تحريك للأسفل"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 active:scale-95 disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleRemovePref(specId)}
                        data-testid={`remove-pref-${specId}`}
                        aria-label={`حذف ${spec.name} من الرغبات`}
                        title="حذف من قائمة الرغبات"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-red-200 bg-red-50/50 text-red-600 transition-colors hover:bg-red-100 active:scale-95 disabled:opacity-35"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                data-testid="preferences-min-counter"
                className={`font-semibold ${
                  canSubmitDoctorPreferences(
                    draftPreferences,
                    minRequiredPreferences,
                    maxAllowedPreferences
                  )
                    ? 'text-emerald-800'
                    : 'text-slate-700'
                }`}
              >
                {canSubmitDoctorPreferences(
                  draftPreferences,
                  minRequiredPreferences,
                  maxAllowedPreferences
                )
                  ? `تم اختيار ${draftPreferences.length} اختصاصاً (الحد الأدنى: ${minRequiredPreferences}، الحد الأقصى: ${maxAllowedPreferences})`
                  : `تم اختيار ${draftPreferences.length} من أصل ${formatArabicSpecialtiesLabel(minRequiredPreferences)} مطلوبة كحد أدنى`}
              </span>
              <span className="font-mono-tabular text-slate-500">
                {draftPreferences.length} / {maxAllowedPreferences}
              </span>
            </div>

            {draftPreferences.length < minRequiredPreferences && (
              <div
                role="alert"
                data-testid="preferences-min-alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <span>
                  يجب اختيار {formatArabicSpecialtiesLabel(minRequiredPreferences)} على الأقل لإتمام الترشيح
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={!canEdit || !hasUnsavedChanges || isSaving}
                onClick={handleRevert}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>استرجاع المحفوظ / تراجع</span>
              </button>

              <button
                type="button"
                disabled={
                  !canEdit ||
                  !canSubmitDoctorPreferences(draftPreferences, minRequiredPreferences, maxAllowedPreferences) ||
                  isSaving
                }
                onClick={handleSave}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save className="h-4 w-4" />
                <span>
                  {isSaving ? 'جارٍ الحفظ والاحتساب...' : 'حفظ الرغبات وإعادة التوزيع'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Available Specialties Pool */}
        <section className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                الاختصاصات المتاحة ({specialties.length})
              </h2>
              <p className="text-xs text-slate-500">
                انقر على زر الإضافة لإدراج الاختصاص في قائمة رغباتك.
              </p>
            </div>

            <div
              data-testid="competition-disclaimer-note"
              className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600"
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
              <span>
                مؤشرات الإقبال والمنافسة تقديرية ومبنية على التوزيع الحي اللحظي، وقد تتغير بدخول
                أو تعديل رغبات بقية الأطباء.
              </span>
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

          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100">
            {availableSpecialties.map((spec) => {
              const isAdded = draftPreferences.includes(spec.id);
              const comp = competitionBySpecId[spec.id];

              const competitionStyles: Record<
                SpecialtyCompetitionLevel,
                { badge: string; dot: string }
              > = {
                high: {
                  badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                  dot: 'bg-emerald-500',
                },
                close: {
                  badge: 'border-amber-200 bg-amber-50 text-amber-800',
                  dot: 'bg-amber-500',
                },
                low: {
                  badge: 'border-red-200 bg-red-50 text-red-800',
                  dot: 'bg-red-500',
                },
                unavailable: {
                  badge: 'border-slate-200 bg-slate-100 text-slate-600',
                  dot: 'bg-slate-400',
                },
              };

              const style = competitionStyles[comp?.level ?? 'unavailable'];

              return (
                <div
                  key={spec.id}
                  data-testid={`specialty-pool-row-${spec.id}`}
                  className="px-4 py-3 hover:bg-slate-50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <p className="text-sm font-semibold text-slate-900 truncate min-w-0">
                      <span className="font-mono-tabular text-xs font-normal text-slate-400 ml-1.5">
                        {String(spec.order).padStart(2, '0')}
                      </span>
                      {spec.name}
                    </p>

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
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>إضافة</span>
                      </button>
                    )}
                  </div>

                  {/* Live Demand & Estimated Competition Badges */}
                  {comp && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        data-testid={`spec-demand-badge-${spec.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 tabular-nums"
                      >
                        <span>المقاعد:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {comp.totalSeats}
                        </strong>
                        <span className="text-slate-300">|</span>
                        <span>رغبة أولى:</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {comp.firstChoiceCount}
                        </strong>
                      </span>

                      <span
                        data-testid={`spec-competition-badge-${spec.id}`}
                        data-competition-level={comp.level}
                        title={
                          comp.cutoffGpa !== null && comp.totalSeats > 0
                            ? `أقل معدل مقبول حالياً: ${formatExactGpa(comp.cutoffGpa)}`
                            : comp.label
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold ${style.badge}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${style.dot}`}
                        />
                        <span>{comp.label}</span>
                        {comp.cutoffGpa !== null &&
                          comp.totalSeats > 0 &&
                          comp.remainingSeats === 0 && (
                            <span className="font-mono-tabular opacity-80">
                              ({formatExactGpa(comp.cutoffGpa)})
                            </span>
                          )}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Change Password Modal */}
      {isPwdModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doctor-change-password-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClosePwdModal();
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2
                    id="doctor-change-password-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    تغيير كلمة المرور
                  </h2>
                  <p className="text-xs text-slate-500 truncate max-w-[260px]">
                    {currentDoctor.fullName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClosePwdModal}
                disabled={isUpdatingPwd}
                aria-label="إغلاق نافذة تغيير كلمة المرور"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPwdChange} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="doc-current-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور الحالية
                </label>
                <div className="relative">
                  <input
                    id="doc-current-password"
                    type={showCurrentPwd ? 'text' : 'password'}
                    value={currentPwdInput}
                    onChange={(e) => {
                      setCurrentPwdInput(e.target.value);
                      setPwdChangeError(null);
                    }}
                    placeholder="أدخل كلمة المرور الحالية"
                    autoComplete="current-password"
                    dir="ltr"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 px-3.5 pl-10 text-sm text-slate-900 text-left focus:border-teal-700 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPwd((v) => !v)}
                    aria-label={showCurrentPwd ? 'إخفاء كلمة المرور الحالية' : 'إظهار كلمة المرور الحالية'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="doc-new-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور الجديدة
                </label>
                <div className="relative">
                  <input
                    id="doc-new-password"
                    type={showNewPwd ? 'text' : 'password'}
                    value={newPwdInput}
                    onChange={(e) => {
                      setNewPwdInput(e.target.value);
                      setPwdChangeError(null);
                    }}
                    placeholder={`لا تقل عن ${MIN_DOCTOR_PASSWORD_LENGTH} أحرف أو أرقام`}
                    autoComplete="new-password"
                    dir="ltr"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 px-3.5 pl-10 text-sm text-slate-900 text-left focus:border-teal-700 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    aria-label={showNewPwd ? 'إخفاء كلمة المرور الجديدة' : 'إظهار كلمة المرور الجديدة'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  يجب أن تتكون من {MIN_DOCTOR_PASSWORD_LENGTH} أحرف أو أرقام على الأقل.
                </p>
              </div>

              <div>
                <label
                  htmlFor="doc-confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  تأكيد كلمة المرور الجديدة
                </label>
                <div className="relative">
                  <input
                    id="doc-confirm-password"
                    type={showConfirmPwd ? 'text' : 'password'}
                    value={confirmPwdInput}
                    onChange={(e) => {
                      setConfirmPwdInput(e.target.value);
                      setPwdChangeError(null);
                    }}
                    placeholder="أعد إدخال كلمة المرور الجديدة"
                    autoComplete="new-password"
                    dir="ltr"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 px-3.5 pl-10 text-sm text-slate-900 text-left focus:border-teal-700 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    aria-label={showConfirmPwd ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {pwdChangeError && (
                <div
                  role="alert"
                  data-testid="doctor-password-error"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{pwdChangeError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClosePwdModal}
                  disabled={isUpdatingPwd}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPwd}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {isUpdatingPwd ? 'جارٍ التحديث...' : 'حفظ كلمة المرور الجديدة'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Submission Confirmation Receipt Modal (Portal) */}
      <SubmissionReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
};
