import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  KeyRound,
  FileSpreadsheet,
  FileJson,
  Printer,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Search,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Edit3,
  Trash2,
  LogOut,
  Upload,
  CloudUpload,
  RefreshCw,
  UserCog,
  UserX,
  UserCheck,
  FlaskConical,
  ListChecks,
  Clock,
} from 'lucide-react';
import {
  ALL_SPECIALTY_TAGS,
  AdminSession,
  AllocationResult,
  AuditLogEntry,
  Doctor,
  SpecialtyTag,
  SystemState,
} from '../types/allocation';
import { getTagStyle } from '../data/seedData';
import {
  exportCredentialsExcel,
  exportFullStateJson,
  exportResultsExcel,
  parseDoctorsFromExcelFile,
  parseFullStateJson,
} from '../utils/importExport';
import { DoctorEditModal } from './DoctorEditModal';
import {
  DoctorDeactivateModal,
  DoctorStatusModalTarget,
} from './DoctorDeactivateModal';
import { JsonPasteModal } from './JsonPasteModal';
import { TestSuitePanel } from './TestSuitePanel';
import { DangerZonePanel } from './DangerZonePanel';
import { AdminUsersPanel } from './AdminUsersPanel';
import { TrialModalAction, TrialSeatsModal } from './TrialSeatsModal';
import { SeedCloudResult, SyncMissingDoctorsResult } from '../services/firestoreService';
import { validateAdminPasswordChange } from '../utils/adminAuth';
import { DangerResetMode } from '../utils/dangerZone';
import {
  buildActiveDynamicRankMap,
  sortDoctorsByGpaDesc,
} from '../utils/doctorRanking';
import {
  DoctorActiveFilter,
  filterDoctorsByActiveState,
  getActiveDoctors,
  getInactiveDoctors,
  isDoctorActive,
} from '../utils/doctorStatus';
import {
  ALL_ADMIN_PERMISSIONS,
  AdminUserDraftInput,
  hasAdminPermission,
  isMainAdminSession,
} from '../utils/adminRbac';
import {
  computeTrialSeatDiffs,
  isTrialModeActive,
} from '../utils/trialSeatsMode';
import {
  MAX_DOCTOR_PREFERENCES,
  MIN_ALLOWED_PREFERENCES,
  resolveMinPreferences,
  validateMinPreferencesInput,
} from '../utils/allocationViews';
import {
  formatDeadlineDisplayAr,
  formatIsoToLocalDateTimeInput,
  parseLocalDateTimeInputToIso,
  sanitizeSubmissionDeadline,
} from '../utils/submissionDeadline';

interface AdminDashboardViewProps {
  state: SystemState;
  allocation: AllocationResult;
  adminSession: AdminSession | null;
  adminSessionNotice: string | null;
  onClearSessionNotice: () => void;
  onLoginMainAdmin: (
    enteredPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLoginSubAdmin: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLogoutAdmin: () => void;
  onVerifyAdminPasswordForAction: (enteredPassword: string) => Promise<boolean>;
  onSaveAdminUser: (
    draft: AdminUserDraftInput,
    editingUserId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleAdminUserStatus: (
    userId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdminUser: (
    userId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleSubmission: () => void;
  onToggleFinalized: () => void;
  onToggleShowTags: () => void;
  onResolveTie: (conflictId: string, orderedDoctorIds: string[]) => void;
  onResetTieResolution: (conflictId: string) => void;
  onUpdateSpecialtySeats: (specId: string, seats: number) => void;
  onToggleSpecialtyTag: (specId: string, tag: SpecialtyTag) => void;
  onStartTrialMode: () => Promise<{
    ok: boolean;
    error?: string;
    preservedExistingBackup?: boolean;
  }>;
  onRevertTrialMode: () => Promise<{ ok: boolean; error?: string }>;
  onApproveTrialMode: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateMinPreferences: (
    nextMin: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSubmissionDeadline: (
    deadlineIso: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  onInspectDoctor: (doctor: Doctor) => void;
  onGenerateAllPasswords: () => void;
  onSaveDoctor: (doctor: Doctor, isNew: boolean) => void;
  onSetDoctorActiveStatus: (
    doctorId: string,
    nextIsActive: boolean,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteDoctor: (doctorId: string) => void;
  onImportDoctorsList: (doctors: Doctor[], sourceLabel: string) => void;
  onRestoreFullState: (newState: SystemState) => void;
  onResetToDefaults: () => void;
  onOpenPrint: () => void;
  onSeedCloudDatabase: () => Promise<SeedCloudResult>;
  onSyncMissingDoctors: () => Promise<SyncMissingDoctorsResult>;
  onChangeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onExecuteDangerReset: (
    mode: DangerResetMode
  ) => Promise<{ ok: boolean; message: string }>;
}

type AdminTab =
  | 'control'
  | 'doctors'
  | 'specialties'
  | 'reports'
  | 'testsuite'
  | 'admins'
  | 'danger';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  state,
  allocation,
  adminSession,
  adminSessionNotice,
  onClearSessionNotice,
  onLoginMainAdmin,
  onLoginSubAdmin,
  onLogoutAdmin,
  onVerifyAdminPasswordForAction,
  onSaveAdminUser,
  onToggleAdminUserStatus,
  onDeleteAdminUser,
  onToggleSubmission,
  onToggleFinalized,
  onToggleShowTags,
  onResolveTie,
  onResetTieResolution,
  onUpdateSpecialtySeats,
  onToggleSpecialtyTag,
  onStartTrialMode,
  onRevertTrialMode,
  onApproveTrialMode,
  onUpdateMinPreferences,
  onUpdateSubmissionDeadline,
  onInspectDoctor,
  onGenerateAllPasswords,
  onSaveDoctor,
  onSetDoctorActiveStatus,
  onDeleteDoctor,
  onImportDoctorsList,
  onRestoreFullState,
  onResetToDefaults,
  onOpenPrint,
  onSeedCloudDatabase,
  onSyncMissingDoctors,
  onChangeAdminPassword,
  onExecuteDangerReset,
}) => {
  const [loginMode, setLoginMode] = useState<'main_admin' | 'sub_admin'>('main_admin');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [subAdminUsername, setSubAdminUsername] = useState('');
  const [subAdminPassword, setSubAdminPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isVerifyingLogin, setIsVerifyingLogin] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('control');
  const [isSeedingCloud, setIsSeedingCloud] = useState(false);
  const [isSyncingDoctors, setIsSyncingDoctors] = useState(false);

  // Change Admin Password card state
  const [currentAdminPwd, setCurrentAdminPwd] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');
  const [confirmAdminPwd, setConfirmAdminPwd] = useState('');
  const [showChangePwds, setShowChangePwds] = useState(false);
  const [isSavingAdminPwd, setIsSavingAdminPwd] = useState(false);
  const [pwdChangeNotice, setPwdChangeNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tie breaker local ordering state keyed by conflictId
  const [tieOrders, setTieOrders] = useState<Record<string, string[]>>({});

  // Doctors tab state
  const [docSearch, setDocSearch] = useState('');
  const [docActiveFilter, setDocActiveFilter] = useState<DoctorActiveFilter>('active');
  const [docStatusFilter, setDocStatusFilter] = useState<'all' | 'accepted' | 'waitlist' | 'tie_pending'>('all');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pageSize, setPageSize] = useState<number>(50);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [statusModalTarget, setStatusModalTarget] =
    useState<DoctorStatusModalTarget | null>(null);

  // Modals & confirmations
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRegenPass, setConfirmRegenPass] = useState(false);
  const [isStartingTrial, setIsStartingTrial] = useState(false);
  const [trialModalAction, setTrialModalAction] = useState<TrialModalAction>(null);
  const [minPrefsInput, setMinPrefsInput] = useState<string>(() =>
    String(resolveMinPreferences(state.settings.minPreferences))
  );
  const [isSavingMinPrefs, setIsSavingMinPrefs] = useState(false);
  const [minPrefsNotice, setMinPrefsNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [deadlineInput, setDeadlineInput] = useState<string>(() =>
    formatIsoToLocalDateTimeInput(state.settings.submissionDeadline)
  );
  const [isSavingDeadline, setIsSavingDeadline] = useState(false);
  const [deadlineNotice, setDeadlineNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Audit log filter
  const [logSearch, setLogSearch] = useState('');
  const [logRoleFilter, setLogRoleFilter] = useState<'all' | AuditLogEntry['actorRole']>('all');

  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonBackupInputRef = useRef<HTMLInputElement>(null);

  const doctorMap = useMemo(
    () => new Map(state.doctors.map((d) => [d.id, d])),
    [state.doctors]
  );

  const activeDoctorsList = useMemo(
    () => getActiveDoctors(state.doctors),
    [state.doctors]
  );
  const inactiveDoctorsList = useMemo(
    () => getInactiveDoctors(state.doctors),
    [state.doctors]
  );

  const dynamicRankByDoctorId = useMemo(
    () => buildActiveDynamicRankMap(state.doctors),
    [state.doctors]
  );

  const specialtyMap = useMemo(
    () => new Map(state.specialties.map((s) => [s.id, s])),
    [state.specialties]
  );

  const isTrialMode = isTrialModeActive(state.settings);
  const trialSummary = useMemo(
    () => computeTrialSeatDiffs(state.specialties, state.settings.trialSeatsBackup),
    [state.specialties, state.settings.trialSeatsBackup]
  );
  const trialDiffBySpecId = useMemo(
    () => new Map(trialSummary.diffs.map((d) => [d.specialtyId, d])),
    [trialSummary.diffs]
  );

  const isMainAdmin = isMainAdminSession(adminSession);
  const canManageSeats = hasAdminPermission(adminSession, 'manage_seats');
  const canManageDoctors = hasAdminPermission(adminSession, 'manage_doctors');
  const canResolveTies = hasAdminPermission(adminSession, 'resolve_ties');
  const canApproveResults = hasAdminPermission(adminSession, 'approve_results');
  const canViewAuditLogs = hasAdminPermission(adminSession, 'view_audit_logs');
  const canEditMinPreferences = hasAdminPermission(adminSession, 'edit_min_preferences');
  const canViewDoctorPreferences = hasAdminPermission(adminSession, 'view_doctor_preferences');
  const canResetSystem = hasAdminPermission(adminSession, 'reset_system');
  const canManageAdmins = hasAdminPermission(adminSession, 'manage_admins');
  const canToggleTags = canApproveResults || canManageSeats;

  const currentMinPreferences = resolveMinPreferences(state.settings.minPreferences);
  const activeSubmissionDeadline = sanitizeSubmissionDeadline(
    state.settings.submissionDeadline
  );

  // Sync local minPreferences input when Firestore updates remotely
  useEffect(() => {
    setMinPrefsInput(String(currentMinPreferences));
  }, [currentMinPreferences]);

  // Sync local deadline input when Firestore updates remotely
  useEffect(() => {
    setDeadlineInput(formatIsoToLocalDateTimeInput(activeSubmissionDeadline));
  }, [activeSubmissionDeadline]);

  // Keep active tab valid if permissions change live or on logout
  useEffect(() => {
    if (!adminSession) {
      setActiveTab('control');
      return;
    }
    if (activeTab === 'admins' && !canManageAdmins) {
      setActiveTab('control');
    } else if (activeTab === 'danger' && !canResetSystem) {
      setActiveTab('control');
    }
  }, [adminSession, activeTab, canManageAdmins, canResetSystem]);

  // Never keep doctor passwords visible if permission is absent/revoked
  useEffect(() => {
    if (!canManageDoctors && showPasswords) {
      setShowPasswords(false);
    }
  }, [canManageDoctors, showPasswords]);

  const handleMainAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    onClearSessionNotice();
    const entered = adminPassInput.trim();
    if (!entered) {
      setLoginError('يرجى إدخال كلمة مرور المدير الرئيسي.');
      return;
    }
    setIsVerifyingLogin(true);
    try {
      const res = await onLoginMainAdmin(entered);
      if (res.ok) {
        setAdminPassInput('');
      } else {
        setLoginError(res.error ?? 'كلمة مرور المدير الرئيسي غير صحيحة.');
      }
    } catch {
      setLoginError('تعذر التحقق من كلمة مرور الإدارة. حاول مرة أخرى.');
    } finally {
      setIsVerifyingLogin(false);
    }
  };

  const handleSubAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    onClearSessionNotice();
    if (!subAdminUsername.trim() || !subAdminPassword.trim()) {
      setLoginError('يرجى إدخال اسم المستخدم وكلمة المرور الخاصة بالمشرف.');
      return;
    }
    setIsVerifyingLogin(true);
    try {
      const res = await onLoginSubAdmin(subAdminUsername, subAdminPassword);
      if (res.ok) {
        setSubAdminUsername('');
        setSubAdminPassword('');
      } else {
        setLoginError(
          res.error ?? 'اسم المستخدم أو كلمة المرور الخاصة بالمشرف غير صحيحة.'
        );
      }
    } catch {
      setLoginError('تعذر التحقق من بيانات المشرف. حاول مرة أخرى.');
    } finally {
      setIsVerifyingLogin(false);
    }
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdChangeNotice(null);

    const check = validateAdminPasswordChange({
      currentPassword: currentAdminPwd,
      newPassword: newAdminPwd,
      confirmPassword: confirmAdminPwd,
    });
    if (!check.valid) {
      setPwdChangeNotice({
        type: 'error',
        text: check.error ?? 'يرجى التحقق من الحقول المدخلة.',
      });
      return;
    }

    setIsSavingAdminPwd(true);
    try {
      const result = await onChangeAdminPassword(currentAdminPwd, newAdminPwd);
      if (result.ok) {
        setCurrentAdminPwd('');
        setNewAdminPwd('');
        setConfirmAdminPwd('');
        setPwdChangeNotice({
          type: 'success',
          text: 'تم تغيير كلمة مرور لوحة الإدارة وحفظها في قاعدة بيانات Firestore بنجاح.',
        });
      } else {
        setPwdChangeNotice({
          type: 'error',
          text: result.error ?? 'تعذر تغيير كلمة المرور.',
        });
      }
    } finally {
      setIsSavingAdminPwd(false);
    }
  };

  if (!adminSession) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <p className="text-xs font-medium text-teal-700">دائرة صحة كركوك</p>
            <h1 className="font-display mt-1 text-xl font-bold text-slate-900">
              لوحة تحكم الإدارة واللجنة المركزية
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              اختر طريقة الدخول كمدير رئيسي أو كأحد المشرفين المعتمدين للوصول حسب الصلاحيات.
            </p>
          </div>

          {adminSessionNotice && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <span>{adminSessionNotice}</span>
              </div>
              <button
                type="button"
                onClick={onClearSessionNotice}
                className="text-[11px] underline shrink-0"
              >
                إغفاء
              </button>
            </div>
          )}

          {/* Dual Login Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setLoginMode('main_admin');
                setLoginError(null);
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                loginMode === 'main_admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المدير الرئيسي
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('sub_admin');
                setLoginError(null);
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                loginMode === 'sub_admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              مشرف / عضو لجنة
            </button>
          </div>

          {loginMode === 'main_admin' ? (
            <form onSubmit={handleMainAdminLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة مرور المدير الرئيسي
                </label>
                <input
                  id="admin-password"
                  type="password"
                  dir="ltr"
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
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
                disabled={isVerifyingLogin}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {isVerifyingLogin ? 'جارٍ التحقق...' : 'دخول لوحة الإدارة'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubAdminLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="subadmin-username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  اسم المستخدم للمشرف
                </label>
                <input
                  id="subadmin-username"
                  type="text"
                  dir="ltr"
                  value={subAdminUsername}
                  onChange={(e) => setSubAdminUsername(e.target.value)}
                  placeholder="committee_01"
                  autoComplete="username"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 font-mono-tabular text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="subadmin-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور الخاصة بالمشرف
                </label>
                <input
                  id="subadmin-password"
                  type="password"
                  dir="ltr"
                  value={subAdminPassword}
                  onChange={(e) => setSubAdminPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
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
                disabled={isVerifyingLogin}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60"
              >
                <UserCog className="h-4 w-4" />
                <span>{isVerifyingLogin ? 'جارٍ التحقق...' : 'دخول بصلاحيات المشرف'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const getOrderedTiedDoctors = (conflictId: string, defaultIds: string[]): string[] => {
    const custom = tieOrders[conflictId];
    if (
      custom &&
      custom.length === defaultIds.length &&
      defaultIds.every((id) => custom.includes(id))
    ) {
      return custom;
    }
    return defaultIds;
  };

  const moveTiedDoctor = (
    conflictId: string,
    defaultIds: string[],
    idx: number,
    dir: -1 | 1
  ) => {
    const current = [...getOrderedTiedDoctors(conflictId, defaultIds)];
    const target = idx + dir;
    if (target < 0 || target >= current.length) return;
    const [moved] = current.splice(idx, 1);
    current.splice(target, 0, moved);
    setTieOrders((prev) => ({ ...prev, [conflictId]: current }));
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseDoctorsFromExcelFile(file, state.specialties);
      onImportDoctorsList(parsed, `ملف Excel (${file.name})`);
      setStatusNotice({
        type: 'success',
        text: `تم استيراد ${parsed.length} طبيباً من ملف Excel وإعادة التوزيع بنجاح.`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل استيراد ملف Excel.',
      });
    }
  };

  const handleJsonBackupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseFullStateJson(text);
      onRestoreFullState(restored);
      setStatusNotice({
        type: 'success',
        text: `تمت استعادة نسخة النظام الكاملة (${restored.doctors.length} طبيباً، ${restored.specialties.length} اختصاصاً).`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح.',
      });
    }
  };

  // Filtered doctors list
  const filteredDoctors = sortDoctorsByGpaDesc(
    filterDoctorsByActiveState(state.doctors, docActiveFilter)
  ).filter((doc) => {
    const active = isDoctorActive(doc);
    const alloc = allocation.byDoctorId[doc.id];
    if (
      docActiveFilter !== 'inactive' &&
      docStatusFilter !== 'all' &&
      (!active || alloc?.status !== docStatusFilter)
    ) {
      return false;
    }
    const q = docSearch.trim().toLowerCase();
    if (!q) return true;
    const dynRank = dynamicRankByDoctorId.get(doc.id);
    return (
      doc.fullName.toLowerCase().includes(q) ||
      (dynRank !== undefined && String(dynRank).includes(q)) ||
      doc.username.toLowerCase().includes(q) ||
      doc.workplace.toLowerCase().includes(q) ||
      (doc.deactivatedReason?.toLowerCase().includes(q) ?? false)
    );
  });

  const effectivePageSize = pageSize === 0 ? filteredDoctors.length || 1 : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredDoctors.length / effectivePageSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pagedDoctors = filteredDoctors.slice(
    safePageIndex * effectivePageSize,
    (safePageIndex + 1) * effectivePageSize
  );

  // Filtered audit logs
  const filteredLogs = state.auditLogs.filter((log) => {
    if (logRoleFilter !== 'all' && log.actorRole !== logRoleFilter) return false;
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.summary.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.actionType.toLowerCase().includes(q)
    );
  });

  const nextSeq =
    state.doctors.reduce((max, d) => (d.seq > max ? d.seq : max), 0) + 1;

  const tabItems: Array<{ key: AdminTab; label: string }> = [
    {
      key: 'control',
      label:
        allocation.conflicts.length > 0
          ? `التحكم وكسر التعادل (${allocation.conflicts.length})`
          : 'التحكم وكسر التعادل',
    },
    {
      key: 'doctors',
      label:
        inactiveDoctorsList.length > 0
          ? `الأطباء وكلمات المرور (${activeDoctorsList.length} نشط · ${inactiveDoctorsList.length} معطّل)`
          : `الأطباء وكلمات المرور (${activeDoctorsList.length})`,
    },
    {
      key: 'specialties',
      label: isTrialMode
        ? `الاختصاصات والمقاعد (${state.specialties.length} · تجريبي)`
        : `الاختصاصات والمقاعد (${state.specialties.length})`,
    },
    { key: 'reports', label: `التقارير وسجل التدقيق (${state.auditLogs.length})` },
    { key: 'testsuite', label: 'فحص النظام الآلي (Test Suite)' },
    ...(canManageAdmins
      ? [
          {
            key: 'admins' as const,
            label: `إدارة حسابات وصلاحيات الإدارة (${(state.adminUsers ?? []).length})`,
          },
        ]
      : []),
    ...(canResetSystem
      ? [{ key: 'danger' as const, label: 'إعادة الضبط والمسح (منطقة خطرة)' }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-teal-700">
            شعبة التدريب والتطوير · نظام الصلاحيات الإدارية المتدرج
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              لوحة تحكم الإدارة الشاملة
            </h1>
            <span
              data-testid="active-admin-badge"
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-950"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
              <span>{adminSession.displayName}</span>
              <span className="text-teal-700">·</span>
              <span className="font-semibold text-teal-800">{adminSession.roleTitle}</span>
            </span>
            <span className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              {isMainAdmin
                ? `كامل الصلاحيات (${ALL_ADMIN_PERMISSIONS.length} / ${ALL_ADMIN_PERMISSIONS.length})`
                : `الصلاحيات: ${adminSession.permissions.length} / ${ALL_ADMIN_PERMISSIONS.length}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('control');
              onLogoutAdmin();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>خروج من الإدارة</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
        {tabItems.map(({ key: tabKey, label }) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tabKey === 'danger'
                ? activeTab === 'danger'
                  ? 'bg-red-700 text-white'
                  : 'text-red-700 hover:bg-red-50 hover:text-red-900'
                : tabKey === 'admins'
                  ? activeTab === 'admins'
                    ? 'bg-teal-800 text-white'
                    : 'text-teal-800 hover:bg-teal-50 hover:text-teal-950'
                  : activeTab === tabKey
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isTrialMode && (
        <div
          role="status"
          data-testid="admin-trial-mode-banner"
          className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-200/80 text-amber-900">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm sm:text-base font-bold text-amber-950">
                    الوضع التجريبي المباشر للمقاعد مُفعّل حالياً
                  </h2>
                  <span className="rounded-md border border-amber-300 bg-white px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-900">
                    {trialSummary.changedCount} اختصاصاً مُعدّلاً · {trialSummary.totalOriginalSeats} ← {trialSummary.totalCurrentSeats} مقعداً
                  </span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  أي تعديل في أعداد المقاعد ينعكس لحظياً في الموقع الحي للأطباء والزوار. المقاعد
                  الأصلية محفوظة في النسخة الاحتياطية ويمكنك استرجاعها أو اعتمادها نهائياً في أي
                  وقت.
                  {state.settings.trialStartedBy && (
                    <span className="mr-1 font-semibold">
                      (بدأها: {state.settings.trialStartedBy})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeTab !== 'specialties' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('specialties')}
                  className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                >
                  الانتقال لتعديل المقاعد
                </button>
              )}
              <button
                type="button"
                disabled={!canManageSeats}
                onClick={() => setTrialModalAction('revert')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600 bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية</span>
              </button>
              <button
                type="button"
                disabled={!canManageSeats}
                onClick={() => setTrialModalAction('approve')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>اعتماد التعديل التجريبي نهائياً</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-xs sm:text-sm font-medium ${
            statusNotice.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-red-300 bg-red-50 text-red-950'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline shrink-0"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* TAB 1: Control, Tie-Breaker & Data Backup */}
      {activeTab === 'control' && (
        <div className="space-y-6">
          {/* Control Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    نافذة تعديل الرغبات
                  </h2>
                  {state.settings.submissionOpen ? (
                    <Unlock className="h-5 w-5 text-emerald-700" />
                  ) : (
                    <Lock className="h-5 w-5 text-amber-700" />
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {state.settings.submissionOpen
                    ? 'التقديم مفتوح حالياً: يمكن للأطباء تعديل وحفظ ترتيب رغباتهم.'
                    : 'التقديم مغلق حالياً: لا يمكن للأطباء تعديل رغباتهم.'}
                </p>
              </div>
              <button
                type="button"
                disabled={!canApproveResults}
                onClick={onToggleSubmission}
                className={`mt-4 w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  state.settings.submissionOpen
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                {!canApproveResults
                  ? 'مقفل — يتطلب صلاحية اعتماد النتائج وفتح/إغلاق التقديم'
                  : state.settings.submissionOpen
                    ? 'إغلاق تعديل الرغبات'
                    : 'فتح تعديل الرغبات'}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    الاعتماد النهائي للنتائج
                  </h2>
                  <ShieldCheck
                    className={`h-5 w-5 ${
                      state.settings.isFinalized ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {state.settings.isFinalized
                    ? 'النتائج معتمدة نهائياً وظاهرة للعموم بصفة نهائية مع قفل التعديل.'
                    : 'النتائج بوضع المسودة الحية. يوصى بحسم جميع حالات التعادل قبل الاعتماد النهائي.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleFinalized}
                disabled={
                  !canApproveResults ||
                  (!state.settings.isFinalized && allocation.conflicts.length > 0)
                }
                className={`mt-4 w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  state.settings.isFinalized
                    ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {!canApproveResults
                  ? 'مقفل — يتطلب صلاحية اعتماد النتائج'
                  : state.settings.isFinalized
                    ? 'إلغاء الاعتماد النهائي (عودة للمسودة)'
                    : allocation.conflicts.length > 0
                      ? 'احسم التعادل أولاً للاعتماد'
                      : 'الاعتماد النهائي للنتائج'}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  عرض الوسوم للعموم
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  التحكم بإظهار أو إخفاء وسوم الاختصاصات (MAJOR, MINOR, حافز, شحيح, محفظة) في
                  الواجهة العامة.
                </p>
              </div>
              <button
                type="button"
                disabled={!canToggleTags}
                onClick={onToggleShowTags}
                className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {!canToggleTags
                  ? 'مقفل — يتطلب صلاحية إدارة المقاعد أو اعتماد النتائج'
                  : state.settings.showTagsPublicly
                    ? 'الوسوم ظاهرة — اضغط للإخفاء'
                    : 'الوسوم مخفية — اضغط للإظهار'}
              </button>
            </div>
          </div>

          {/* Automatic Submission Closing Deadline & Countdown Timer Card */}
          <section
            data-testid="admin-submission-deadline-card"
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    تاريخ ووقت إغلاق التقديم تلقائياً (العدّاد التنازلي)
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    خيار اختياري يظهر شريط عدّاد تنازلي للجميع في أعلى الموقع عند فتح التقديم، ويغلق
                    التقديم تلقائياً في قاعدة البيانات فور وصول العدّاد إلى الصفر مع تسجيل ذلك في سجل
                    العمليات.
                  </p>
                </div>
              </div>

              <span
                data-testid="admin-current-deadline-badge"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  activeSubmissionDeadline
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                {activeSubmissionDeadline
                  ? `موعد الإغلاق: ${formatDeadlineDisplayAr(activeSubmissionDeadline)}`
                  : 'المؤقت غير مفعّل (إغلاق يدوي)'}
              </span>
            </div>

            {!canApproveResults ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                <span>
                  وضع القراءة فقط — يتطلب ضبط أو إلغاء مؤقت الإغلاق التلقائي صلاحية: اعتماد النتائج
                  وفتح/إغلاق التقديم.
                </span>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setDeadlineNotice(null);
                  const parsed = parseLocalDateTimeInputToIso(deadlineInput);
                  if (!parsed.valid) {
                    setDeadlineNotice({ type: 'error', text: parsed.error });
                    return;
                  }
                  setIsSavingDeadline(true);
                  try {
                    const res = await onUpdateSubmissionDeadline(parsed.iso);
                    if (res.ok) {
                      setDeadlineNotice({
                        type: 'success',
                        text: state.settings.submissionOpen
                          ? `تم حفظ موعد الإغلاق التلقائي (${formatDeadlineDisplayAr(parsed.iso)}) وتفعيل شريط العدّاد التنازلي للجميع.`
                          : `تم حفظ موعد الإغلاق التلقائي (${formatDeadlineDisplayAr(parsed.iso)}). سيظهر العدّاد التنازلي فور فتح نافذة التقديم.`,
                      });
                    } else {
                      setDeadlineNotice({
                        type: 'error',
                        text: res.error ?? 'تعذر حفظ موعد الإغلاق التلقائي.',
                      });
                    }
                  } finally {
                    setIsSavingDeadline(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 max-w-sm">
                    <label
                      htmlFor="admin-submission-deadline-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      تاريخ ووقت إغلاق التقديم تلقائياً
                    </label>
                    <input
                      id="admin-submission-deadline-input"
                      data-testid="admin-submission-deadline-input"
                      type="datetime-local"
                      dir="ltr"
                      value={deadlineInput}
                      onChange={(e) => {
                        setDeadlineInput(e.target.value);
                        setDeadlineNotice(null);
                      }}
                      className="font-mono-tabular w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      data-testid="admin-save-deadline-button"
                      disabled={isSavingDeadline || !deadlineInput.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isSavingDeadline ? 'جارٍ الحفظ...' : 'حفظ الموعد'}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="admin-cancel-deadline-button"
                      disabled={isSavingDeadline || !activeSubmissionDeadline}
                      onClick={async () => {
                        setDeadlineNotice(null);
                        setIsSavingDeadline(true);
                        try {
                          const res = await onUpdateSubmissionDeadline(null);
                          if (res.ok) {
                            setDeadlineInput('');
                            setDeadlineNotice({
                              type: 'success',
                              text: 'تم إلغاء مؤقت الإغلاق التلقائي وإخفاء شريط العدّاد التنازلي.',
                            });
                          } else {
                            setDeadlineNotice({
                              type: 'error',
                              text: res.error ?? 'تعذر إلغاء مؤقت الإغلاق التلقائي.',
                            });
                          }
                        } finally {
                          setIsSavingDeadline(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>إلغاء المؤقت</span>
                    </button>
                  </div>
                </div>

                {deadlineNotice && (
                  <div
                    role="status"
                    data-testid="admin-deadline-notice"
                    className={`rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                      deadlineNotice.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {deadlineNotice.text}
                  </div>
                )}
              </form>
            )}
          </section>

          {/* Dynamic Min Preferences Card */}
          <section
            data-testid="admin-min-preferences-card"
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
                  <ListChecks className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    الحد الأدنى لعدد الاختيارات المطلوبة
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    يحدد أقل عدد من الاختصاصات يجب على الطبيب اختياره قبل تفعيل زر حفظ الرغبات في
                    بوابة الطبيب (بين {MIN_ALLOWED_PREFERENCES} و {MAX_DOCTOR_PREFERENCES} اختصاصاً).
                  </p>
                </div>
              </div>

              <span
                data-testid="admin-current-min-preferences-badge"
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono-tabular text-xs font-bold text-teal-900 whitespace-nowrap shrink-0"
              >
                الحد الحالي: {currentMinPreferences} / {MAX_DOCTOR_PREFERENCES}
              </span>
            </div>

            {!canEditMinPreferences ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                <span>
                  وضع القراءة فقط — يتطلب تعديل الحد الأدنى للاختيارات صلاحية: تعديل الحد الأدنى
                  لعدد الاختيارات.
                </span>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setMinPrefsNotice(null);
                  const check = validateMinPreferencesInput(minPrefsInput);
                  if (!check.valid) {
                    setMinPrefsNotice({ type: 'error', text: check.error });
                    return;
                  }
                  if (check.value === currentMinPreferences) {
                    setMinPrefsNotice({
                      type: 'success',
                      text: `الحد الأدنى مضبوط بالفعل على ${check.value} اختصاصاً.`,
                    });
                    return;
                  }
                  setIsSavingMinPrefs(true);
                  try {
                    const res = await onUpdateMinPreferences(check.value);
                    if (res.ok) {
                      setMinPrefsNotice({
                        type: 'success',
                        text: `تم تحديث الحد الأدنى للاختيارات إلى ${check.value} وحفظه في Firestore وتطبيقه فوراً على بوابة الطبيب.`,
                      });
                    } else {
                      setMinPrefsNotice({
                        type: 'error',
                        text: res.error ?? 'تعذر حفظ الحد الأدنى للاختيارات.',
                      });
                    }
                  } finally {
                    setIsSavingMinPrefs(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-min-preferences-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      عدد الاختيارات المطلوبة كحد أدنى ({MIN_ALLOWED_PREFERENCES} – {MAX_DOCTOR_PREFERENCES})
                    </label>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={
                          isSavingMinPrefs ||
                          (Number(minPrefsInput) || currentMinPreferences) <= MIN_ALLOWED_PREFERENCES
                        }
                        onClick={() => {
                          const cur = Number(minPrefsInput) || currentMinPreferences;
                          setMinPrefsInput(String(Math.max(MIN_ALLOWED_PREFERENCES, Math.floor(cur) - 1)));
                          setMinPrefsNotice(null);
                        }}
                        aria-label="إنقاص الحد الأدنى للاختيارات"
                        className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        id="admin-min-preferences-input"
                        data-testid="admin-min-preferences-input"
                        type="number"
                        min={MIN_ALLOWED_PREFERENCES}
                        max={MAX_DOCTOR_PREFERENCES}
                        step={1}
                        dir="ltr"
                        disabled={isSavingMinPrefs}
                        value={minPrefsInput}
                        onChange={(e) => {
                          setMinPrefsInput(e.target.value);
                          setMinPrefsNotice(null);
                        }}
                        className="w-24 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-center font-mono-tabular text-sm font-bold text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={
                          isSavingMinPrefs ||
                          (Number(minPrefsInput) || currentMinPreferences) >= MAX_DOCTOR_PREFERENCES
                        }
                        onClick={() => {
                          const cur = Number(minPrefsInput) || currentMinPreferences;
                          setMinPrefsInput(String(Math.min(MAX_DOCTOR_PREFERENCES, Math.floor(cur) + 1)));
                          setMinPrefsNotice(null);
                        }}
                        aria-label="زيادة الحد الأدنى للاختيارات"
                        className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    data-testid="save-min-preferences-btn"
                    disabled={isSavingMinPrefs}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-800 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-900 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ListChecks className="h-4 w-4" />
                    <span>
                      {isSavingMinPrefs ? 'جارٍ الحفظ في Firestore...' : 'حفظ الحد الأدنى'}
                    </span>
                  </button>
                </div>

                {minPrefsNotice && (
                  <div
                    role={minPrefsNotice.type === 'error' ? 'alert' : 'status'}
                    className={`flex items-center gap-2 rounded-lg border p-3 text-xs font-medium ${
                      minPrefsNotice.type === 'success'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                        : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {minPrefsNotice.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{minPrefsNotice.text}</span>
                  </div>
                )}
              </form>
            )}
          </section>

          {/* Change Admin Password Card (Main Admin only) */}
          {isMainAdmin && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-teal-700" />
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      تغيير كلمة مرور الإدارة
                    </h2>
                    <p className="text-xs text-slate-500">
                      يتم حفظ كلمة المرور الجديدة مباشرة في قاعدة بيانات Cloud Firestore مع توثيق
                      العملية في سجل العمليات دون إظهار نص كلمة المرور.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChangePwds((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showChangePwds ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showChangePwds ? 'إخفاء الحقول' : 'إظهار الحقول'}</span>
                </button>
              </div>

              <form onSubmit={handlePasswordChangeSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label
                      htmlFor="admin-current-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      كلمة المرور الحالية
                    </label>
                    <input
                      id="admin-current-password"
                      type={showChangePwds ? 'text' : 'password'}
                      dir="ltr"
                      value={currentAdminPwd}
                      onChange={(e) => setCurrentAdminPwd(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-new-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      كلمة المرور الجديدة (6 أحرف/أرقام فأكثر)
                    </label>
                    <input
                      id="admin-new-password"
                      type={showChangePwds ? 'text' : 'password'}
                      dir="ltr"
                      value={newAdminPwd}
                      onChange={(e) => setNewAdminPwd(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      تأكيد كلمة المرور الجديدة
                    </label>
                    <input
                      id="admin-confirm-password"
                      type={showChangePwds ? 'text' : 'password'}
                      dir="ltr"
                      value={confirmAdminPwd}
                      onChange={(e) => setConfirmAdminPwd(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {pwdChangeNotice && (
                  <div
                    role={pwdChangeNotice.type === 'error' ? 'alert' : 'status'}
                    className={`flex items-center gap-2 rounded-lg border p-3 text-xs font-medium ${
                      pwdChangeNotice.type === 'success'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                        : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {pwdChangeNotice.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{pwdChangeNotice.text}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingAdminPwd}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {isSavingAdminPwd ? 'جارٍ حفظ كلمة المرور...' : 'حفظ كلمة المرور الجديدة'}
                    </span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Tie-Breaker Tool */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  أداة كسر التعادل اليدوي (Manual Tie-Breaker)
                </h2>
                <p className="text-xs text-slate-500">
                  عند تساوي المعدل التراكمي على آخر مقعد شاغر، يتوقف التوزيع التلقائي للمتنافسين
                  حتى تحسم اللجنة الأولوية يدوياً.
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                حالات معلقة: {allocation.conflicts.length}
              </span>
            </div>

            <div className="p-5 space-y-5">
              {!canResolveTies && (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-700">
                  <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                  <span>
                    وضع القراءة فقط — يتطلب كسر التعادل أو إلغاء الحسم صلاحية: حسم التعادل.
                  </span>
                </div>
              )}
              {allocation.conflicts.length === 0 ? (
                <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                  <span>
                    لا توجد حالات تعادل معلقة حالياً — جميع الاختصاصات والمقاعد موزعة تلقائياً.
                  </span>
                </div>
              ) : (
                allocation.conflicts.map((conflict) => {
                  const orderedIds = getOrderedTiedDoctors(
                    conflict.id,
                    conflict.tiedDoctorIds
                  );
                  return (
                    <div
                      key={conflict.id}
                      data-testid={`tie-conflict-${conflict.id}`}
                      className="rounded-xl border border-amber-300 bg-amber-50/40 p-4 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            تعادل على اختصاص: {conflict.specialtyName}
                          </h3>
                          <p className="text-xs text-slate-600">
                            المعدل المتساوي:{' '}
                            <span className="font-mono-tabular font-bold text-slate-900">
                              {Number(conflict.gpa.toFixed(5))}
                            </span>{' '}
                            · المقاعد المتنافس عليها:{' '}
                            <span className="font-mono-tabular font-bold">
                              {conflict.availableSeats}
                            </span>{' '}
                            · عدد المتنافسين:{' '}
                            <span className="font-mono-tabular font-bold">
                              {conflict.tiedDoctorIds.length}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!canResolveTies}
                          onClick={() => onResolveTie(conflict.id, orderedIds)}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {canResolveTies ? 'اعتماد الترتيب وكسر التعادل' : 'مقفل (صلاحية حسم التعادل)'}
                        </button>
                      </div>

                      <div className="space-y-2">
                        {orderedIds.map((docId, idx) => {
                          const doc = doctorMap.get(docId);
                          if (!doc) return null;
                          const isWinnerSlot = idx < conflict.availableSeats;
                          return (
                            <div
                              key={docId}
                              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
                                isWinnerSlot
                                  ? 'border-teal-300 bg-white'
                                  : 'border-slate-200 bg-slate-50'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-tabular text-xs font-bold text-slate-500">
                                    أولوية #{idx + 1}
                                  </span>
                                  {canViewDoctorPreferences ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectDoctor(doc)}
                                      title="عرض تفاصيل اختيارات ورغبات الطبيب"
                                      aria-label={`عرض اختيارات ورغبات ${doc.fullName}`}
                                      className="group inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 hover:text-teal-800 focus:outline-none focus:underline"
                                    >
                                      <span className="group-hover:underline decoration-teal-600/60 underline-offset-2">
                                        {doc.fullName}
                                      </span>
                                      <Eye
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-teal-700"
                                      />
                                    </button>
                                  ) : (
                                    <span className="text-sm font-bold text-slate-900">
                                      {doc.fullName}
                                    </span>
                                  )}
                                  <span className="font-mono-tabular text-xs text-slate-500">
                                    (تسلسل {dynamicRankByDoctorId.get(doc.id) ?? doc.seq})
                                  </span>
                                  {isWinnerSlot && (
                                    <span className="text-xs font-semibold text-teal-700">
                                      — مرشح للفوز بالمقعد
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600">
                                  المعدل: <span className="font-mono-tabular">{Number(doc.gpa.toFixed(5))}</span> ·{' '}
                                  {doc.workplace} · {doc.residence}
                                  {doc.notes ? ` · ملاحظة: ${doc.notes}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canResolveTies || idx === 0}
                                  onClick={() =>
                                    moveTiedDoctor(conflict.id, conflict.tiedDoctorIds, idx, -1)
                                  }
                                  aria-label={`تقديم ${doc.fullName} في كسر التعادل`}
                                  className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                                >
                                  <ArrowUp className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canResolveTies || idx === orderedIds.length - 1}
                                  onClick={() =>
                                    moveTiedDoctor(conflict.id, conflict.tiedDoctorIds, idx, 1)
                                  }
                                  aria-label={`تأخير ${doc.fullName} في كسر التعادل`}
                                  className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                                >
                                  <ArrowDown className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Saved Tie Resolutions */}
              {Object.keys(state.tieResolutions).length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-bold text-slate-700 mb-2">
                    قرارات كسر التعادل المحفوظة سابقاً:
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(state.tieResolutions).map(([cid, docIds]) => {
                      const [gpaKey, specId] = cid.split('__');
                      const specName = specialtyMap.get(specId)?.name ?? specId;
                      return (
                        <div
                          key={cid}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                        >
                          <span>
                            <strong>{specName}</strong> (معدل{' '}
                            <span className="font-mono-tabular">{gpaKey}</span>): الأولوية لـ{' '}
                            {docIds
                              .map((id) => doctorMap.get(id)?.fullName ?? id)
                              .join(' ثم ')}
                          </span>
                          <button
                            type="button"
                            disabled={!canResolveTies}
                            onClick={() => onResetTieResolution(cid)}
                            className="text-red-700 font-semibold hover:underline disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            إلغاء الحسم
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Import / Export / Cloud-Ready Sync */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                استيراد البيانات والنسخ الاحتياطي (JSON / Excel)
              </h2>
              <p className="text-xs text-slate-500">
                يمكنك لصق مصفوفة الـ 143 طبيباً بصيغة JSON مباشرة أو استيرادها من ملف Excel، مع
                إمكانية أخذ نسخة احتياطية كاملة للنظام أو مزامنة الأطباء الجدد دون المساس برغبات
                وكلمات مرور الأطباء الحاليين.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!canManageDoctors || isSyncingDoctors}
                onClick={async () => {
                  setIsSyncingDoctors(true);
                  try {
                    const res = await onSyncMissingDoctors();
                    setStatusNotice({
                      type: 'success',
                      text:
                        res.addedCount === 0
                          ? `جميع الأطباء موجودون بالفعل في Firestore (${res.totalDoctorsInCloud} طبيباً) — لم تُعدل أي بيانات حالية.`
                          : `تمت إضافة (${res.addedCount}) طبيب جديد إلى Firestore: ${res.addedDoctorNames.join('، ')} دون المساس برغبات أو كلمات مرور الأطباء الحاليين (الإجمالي السحابي: ${res.totalDoctorsInCloud}).`,
                    });
                  } catch (err) {
                    setStatusNotice({
                      type: 'error',
                      text: `تعذر مزامنة الأطباء الجدد مع Firestore: ${err instanceof Error ? err.message : 'تحقق من الاتصال وصلاحيات Firestore'}.`,
                    });
                  } finally {
                    setIsSyncingDoctors(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncingDoctors ? 'animate-spin' : ''}`} />
                <span>
                  {isSyncingDoctors ? 'جارٍ فحص ومزامنة الأطباء...' : 'مزامنة الأطباء الجدد'}
                </span>
              </button>

              <button
                type="button"
                disabled={!canManageDoctors || isSeedingCloud}
                onClick={async () => {
                  setIsSeedingCloud(true);
                  try {
                    const res = await onSeedCloudDatabase();
                    setStatusNotice({
                      type: 'success',
                      text:
                        res.seededDoctors === 0 && res.seededSpecialties === 0
                          ? `قاعدة البيانات السحابية محدثة مسبقاً دون تكرار (${res.totalDoctorsInCloud} طبيباً و${res.totalSpecialtiesInCloud} اختصاصاً في Firestore).`
                          : `تم رفع البيانات الأولية إلى Firestore بنجاح: ${res.seededDoctors} طبيباً و${res.seededSpecialties} اختصاصاً (الإجمالي السحابي: ${res.totalDoctorsInCloud} طبيباً و${res.totalSpecialtiesInCloud} اختصاصاً).`,
                    });
                  } catch (err) {
                    setStatusNotice({
                      type: 'error',
                      text: `تعذر رفع البيانات الأولية إلى السحابة: ${err instanceof Error ? err.message : 'تحقق من الاتصال وصلاحيات Firestore'}.`,
                    });
                  } finally {
                    setIsSeedingCloud(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CloudUpload className="h-4 w-4" />
                <span>
                  {isSeedingCloud
                    ? 'جارٍ الرفع إلى السحابة...'
                    : 'رفع البيانات الأولية (143 طبيباً و32 اختصاصاً) إلى السحابة'}
                </span>
              </button>

              <button
                type="button"
                disabled={!canManageDoctors}
                onClick={() => setIsJsonModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileJson className="h-4 w-4" />
                <span>لصق / استيراد مصفوفة أطباء (JSON)</span>
              </button>

              <button
                type="button"
                disabled={!canManageDoctors}
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>استيراد أطباء من Excel (.xlsx)</span>
              </button>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => exportFullStateJson(state)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <FileJson className="h-4 w-4 text-slate-600" />
                <span>تصدير نسخة النظام الكاملة (JSON)</span>
              </button>

              <button
                type="button"
                disabled={!canResetSystem}
                onClick={() => jsonBackupInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Upload className="h-4 w-4 text-slate-600" />
                <span>استعادة نسخة النظام (JSON)</span>
              </button>
              <input
                ref={jsonBackupInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleJsonBackupUpload}
                className="hidden"
              />

              {canResetSystem &&
                (!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>إعادة ضبط البيانات الافتراضية</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5">
                    <span className="text-xs font-semibold text-red-900">تأكيد الاستعادة؟</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetToDefaults();
                        setConfirmReset(false);
                        setStatusNotice({
                          type: 'success',
                          text: 'تمت استعادة البيانات الأساسية الافتراضية (32 اختصاصاً و143 طبيباً).',
                        });
                      }}
                      className="rounded bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      نعم، أعد الضبط
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      إلغاء
                    </button>
                  </div>
                ))}
            </div>
            {(!canManageDoctors || !canResetSystem) && (
              <p className="text-[11px] font-medium text-slate-500">
                ملاحظة: بعض أزرار الاستيراد أو الاستعادة مقفلة لعدم توفر صلاحية إدارة الأطباء أو
                إعادة الضبط لحسابك.
              </p>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Doctors & Passwords */}
      {activeTab === 'doctors' && (
        <div className="space-y-4">
          {!canManageDoctors && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-950">
              <Lock className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                وضع القراءة فقط — لا تملك صلاحية تعديل الأطباء أو عرض وتوليد وتصدير كلمات
                المرور (الصلاحية المطلوبة: إدارة الأطباء وكلمات المرور).
              </span>
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
            {/* Row 1: Account Activity Filter (Active / Inactive / All) + Action Buttons */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="group"
                aria-label="تصفية حسابات الأطباء حسب حالة التفعيل"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  data-testid="filter-doctors-active"
                  onClick={() => {
                    setDocActiveFilter('active');
                    setPageIndex(0);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    docActiveFilter === 'active'
                      ? 'bg-white text-teal-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الأطباء النشطون ({activeDoctorsList.length})
                </button>
                <button
                  type="button"
                  data-testid="filter-doctors-inactive"
                  onClick={() => {
                    setDocActiveFilter('inactive');
                    setDocStatusFilter('all');
                    setPageIndex(0);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    docActiveFilter === 'inactive'
                      ? 'bg-white text-red-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الحسابات المُلغى تفعيلها ({inactiveDoctorsList.length})
                </button>
                <button
                  type="button"
                  data-testid="filter-doctors-all"
                  onClick={() => {
                    setDocActiveFilter('all');
                    setPageIndex(0);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    docActiveFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الكل ({state.doctors.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canManageDoctors}
                  onClick={() => setShowPasswords((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showPasswords ? 'إخفاء كلمات المرور' : 'إظهار كلمات المرور'}</span>
                </button>

                {!confirmRegenPass ? (
                  <button
                    type="button"
                    disabled={!canManageDoctors}
                    onClick={() => setConfirmRegenPass(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-700" />
                    <span>توليد كلمات مرور للجميع</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1">
                    <span className="text-xs font-semibold text-amber-900">توليد جديد؟</span>
                    <button
                      type="button"
                      onClick={() => {
                        onGenerateAllPasswords();
                        setConfirmRegenPass(false);
                        setShowPasswords(true);
                        setStatusNotice({
                          type: 'success',
                          text: 'تم توليد كلمات مرور جديدة وفريدة لجميع الأطباء.',
                        });
                      }}
                      className="rounded bg-amber-800 px-2 py-1 text-xs font-semibold text-white"
                    >
                      تأكيد
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRegenPass(false)}
                      className="rounded bg-white px-2 py-1 text-xs border border-slate-300"
                    >
                      إلغاء
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canManageDoctors}
                  onClick={() => exportCredentialsExcel(state.doctors)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>تصدير الحسابات Excel (.xlsx)</span>
                </button>

                <button
                  type="button"
                  disabled={!canManageDoctors}
                  onClick={() => {
                    setEditingDoctor(null);
                    setIsEditModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة طبيب</span>
                </button>
              </div>
            </div>

            {/* Row 2: Search + Allocation Status Filter */}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <label htmlFor="admin-doc-search" className="sr-only">
                  بحث في الأطباء
                </label>
                <input
                  id="admin-doc-search"
                  type="search"
                  value={docSearch}
                  onChange={(e) => {
                    setDocSearch(e.target.value);
                    setPageIndex(0);
                  }}
                  placeholder="بحث بالاسم، التسلسل، المستخدم، أو العمل..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              {docActiveFilter !== 'inactive' && (
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['all', 'الكل'],
                      ['accepted', 'مقبول'],
                      ['waitlist', 'احتياط'],
                      ['tie_pending', 'تعادل'],
                    ] as const
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setDocStatusFilter(st);
                        setPageIndex(0);
                      }}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        docStatusFilter === st
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Doctors Table */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {pagedDoctors.length === 0 ? (
              <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                {docActiveFilter === 'inactive' && inactiveDoctorsList.length === 0
                  ? 'لا توجد حسابات أطباء مُلغى تفعيلها حالياً.'
                  : 'لا يوجد أطباء يطابقون معايير البحث أو التصفية الحالية.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 font-semibold w-14">ت</th>
                      <th className="px-3 py-2.5 font-semibold">الاسم الكامل</th>
                      <th className="px-3 py-2.5 font-semibold w-20">المعدل</th>
                      <th className="px-3 py-2.5 font-semibold w-14">الجنس</th>
                      <th className="px-3 py-2.5 font-semibold">محل الاشتغال</th>
                      <th className="px-3 py-2.5 font-semibold">اسم المستخدم</th>
                      <th className="px-3 py-2.5 font-semibold">كلمة المرور</th>
                      <th className="px-3 py-2.5 font-semibold">القبول / الحالة</th>
                      <th className="px-3 py-2.5 font-semibold w-44">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDoctors.map((doc) => {
                      const active = isDoctorActive(doc);
                      const alloc = allocation.byDoctorId[doc.id];
                      const dynRank = dynamicRankByDoctorId.get(doc.id);
                      return (
                        <tr
                          key={doc.id}
                          className={
                            active
                              ? 'hover:bg-slate-50'
                              : 'bg-red-50/35 hover:bg-red-50/60'
                          }
                        >
                          <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                            {active ? (dynRank ?? doc.seq) : '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {canViewDoctorPreferences ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectDoctor(doc)}
                                  title="عرض تفاصيل اختيارات ورغبات الطبيب"
                                  aria-label={`عرض اختيارات ورغبات ${doc.fullName}`}
                                  className={`group inline-flex items-center gap-1.5 text-right font-medium focus:outline-none focus:underline ${
                                    active
                                      ? 'text-slate-900 hover:text-teal-800'
                                      : 'text-slate-500 line-through decoration-red-400 hover:text-slate-800'
                                  }`}
                                >
                                  <span className="group-hover:underline decoration-teal-600/60 underline-offset-2">
                                    {doc.fullName}
                                  </span>
                                  <Eye
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-teal-700"
                                  />
                                </button>
                              ) : (
                                <span
                                  className={`font-medium ${
                                    active
                                      ? 'text-slate-900'
                                      : 'text-slate-500 line-through decoration-red-400'
                                  }`}
                                >
                                  {doc.fullName}
                                </span>
                              )}
                              {!active && (
                                <span className="rounded border border-red-200 bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800">
                                  مُلغى تفعيله
                                </span>
                              )}
                            </div>
                            {!active && doc.deactivatedReason && (
                              <p className="mt-0.5 text-[11px] text-red-700">
                                السبب: {doc.deactivatedReason}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900">
                            {Number(doc.gpa.toFixed(5))}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{doc.gender}</td>
                          <td className="px-3 py-2.5 text-slate-600 max-w-[160px] truncate">
                            {doc.workplace}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-right text-slate-700">
                            {doc.username}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-right text-slate-800">
                            {canManageDoctors && showPasswords ? doc.password : '••••••••'}
                          </td>
                          <td className="px-3 py-2.5">
                            {!active ? (
                              <span className="font-semibold text-red-700">
                                مستبعد من التوزيع
                              </span>
                            ) : alloc?.status === 'accepted' ? (
                              <span className="font-semibold text-teal-800">
                                {alloc.specialtyName}
                              </span>
                            ) : alloc?.status === 'tie_pending' ? (
                              <span className="font-semibold text-amber-700">تعادل معلق</span>
                            ) : (
                              <span className="text-slate-500">احتياط</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!canManageDoctors}
                                onClick={() => {
                                  setEditingDoctor(doc);
                                  setIsEditModalOpen(true);
                                }}
                                aria-label={`تعديل ${doc.fullName}`}
                                className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {active ? (
                                <button
                                  type="button"
                                  disabled={!canManageDoctors}
                                  onClick={() =>
                                    setStatusModalTarget({
                                      doctor: doc,
                                      action: 'deactivate',
                                      allocation: alloc,
                                    })
                                  }
                                  aria-label={`إلغاء تفعيل حساب ${doc.fullName}`}
                                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  <span>إلغاء تفعيل الحساب</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canManageDoctors}
                                  onClick={() =>
                                    setStatusModalTarget({
                                      doctor: doc,
                                      action: 'reactivate',
                                    })
                                  }
                                  aria-label={`إعادة تفعيل حساب ${doc.fullName}`}
                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0"
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  <span>إعادة تفعيل الحساب</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>
                  عرض {pagedDoctors.length} من أصل {filteredDoctors.length} طبيباً
                </span>
                <label htmlFor="doc-page-size" className="sr-only">
                  عدد الصفوف
                </label>
                <select
                  id="doc-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPageIndex(0);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value={25}>25 لكل صفحة</option>
                  <option value={50}>50 لكل صفحة</option>
                  <option value={0}>عرض الكل</option>
                </select>
              </div>

              {pageSize !== 0 && totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePageIndex === 0}
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium disabled:opacity-40"
                  >
                    السابق
                  </button>
                  <span className="font-mono-tabular">
                    {safePageIndex + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePageIndex >= totalPages - 1}
                    onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium disabled:opacity-40"
                  >
                    التالي
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Specialties & Seats */}
      {activeTab === 'specialties' && (
        <div className="space-y-4">
          {!canManageSeats && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-950">
              <Lock className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                وضع القراءة فقط — يتطلب تعديل عدد المقاعد أو الوسوم صلاحية: إدارة المقاعد
                والاختصاصات.
              </span>
            </div>
          )}

          {/* Live Trial Seats Mode Control Card */}
          <section
            data-testid="trial-seats-control-card"
            className={`rounded-xl border p-5 space-y-4 ${
              isTrialMode
                ? 'border-amber-300 bg-amber-50/50'
                : 'border-teal-200 bg-white'
            }`}
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                    isTrialMode
                      ? 'bg-amber-200/80 text-amber-900'
                      : 'bg-teal-50 text-teal-800 border border-teal-200'
                  }`}
                >
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      الوضع التجريبي المباشر للمقاعد
                    </h2>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        isTrialMode
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isTrialMode ? 'مُفعّل على الموقع الحي' : 'غير مُفعّل (الوضع الرسمي)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    {isTrialMode
                      ? 'النسخة الاحتياطية للمقاعد الأصلية محفوظة بأمان في قاعدة البيانات. أي تعديل تجريه على أعداد المقاعد أدناه يظهر فوراً للأطباء والزوار مع إمكانية التراجع الكامل أو الاعتماد النهائي.'
                      : 'عند تفعيل الوضع التجريبي المباشر، يحفظ النظام تلقائياً نسخة احتياطية لأعداد المقاعد الأصلية (الـ 32 اختصاصاً)، ثم تتيح لك تجربة تعديل المقاعد ومشاهدة أثرها الفوري لدى الأطباء والزوار مع إمكانية إلغائها أو اعتمادها نهائياً.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {!isTrialMode ? (
                  <button
                    type="button"
                    data-testid="start-trial-seats-btn"
                    disabled={!canManageSeats || isStartingTrial}
                    onClick={async () => {
                      setIsStartingTrial(true);
                      try {
                        const res = await onStartTrialMode();
                        if (res.ok) {
                          setStatusNotice({
                            type: 'success',
                            text: res.preservedExistingBackup
                              ? 'الوضع التجريبي المباشر للمقاعد مُفعّل بالفعل مع الاحتفاظ بالنسخة الاحتياطية الأصلية.'
                              : 'تم تفعيل الوضع التجريبي المباشر للمقاعد وحفظ نسخة احتياطية للمقاعد الأصلية بنجاح. أي تعديل على المقاعد سيظهر فوراً للجميع.',
                          });
                        } else {
                          setStatusNotice({
                            type: 'error',
                            text: res.error ?? 'تعذر تفعيل الوضع التجريبي للمقاعد.',
                          });
                        }
                      } finally {
                        setIsStartingTrial(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    <FlaskConical className="h-4 w-4" />
                    <span>
                      {isStartingTrial
                        ? 'جارٍ حفظ النسخة الاحتياطية وتفعيل التجربة...'
                        : 'تفعيل الوضع التجريبي المباشر للمقاعد'}
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="open-trial-revert-btn"
                      disabled={!canManageSeats}
                      onClick={() => setTrialModalAction('revert')}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية</span>
                    </button>
                    <button
                      type="button"
                      data-testid="open-trial-approve-btn"
                      disabled={!canManageSeats}
                      onClick={() => setTrialModalAction('approve')}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>اعتماد التعديل التجريبي نهائياً</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {isTrialMode && (
              <div className="grid grid-cols-2 gap-3 border-t border-amber-200 pt-3.5 sm:grid-cols-4">
                <div className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">المقاعد الأصلية المحفوظة</p>
                  <p className="font-mono-tabular mt-0.5 text-base font-bold text-slate-900">
                    {trialSummary.totalOriginalSeats}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">المقاعد التجريبية الحالية</p>
                  <p className="font-mono-tabular mt-0.5 text-base font-bold text-teal-800">
                    {trialSummary.totalCurrentSeats}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">صافي التغيير</p>
                  <p
                    className={`font-mono-tabular mt-0.5 text-base font-bold ${
                      trialSummary.totalDelta > 0
                        ? 'text-emerald-700'
                        : trialSummary.totalDelta < 0
                          ? 'text-red-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {trialSummary.totalDelta > 0
                      ? `+${trialSummary.totalDelta}`
                      : trialSummary.totalDelta}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">الاختصاصات المعدّلة</p>
                  <p className="font-mono-tabular mt-0.5 text-base font-bold text-amber-800">
                    {trialSummary.changedCount} / {state.specialties.length}
                  </p>
                </div>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                إدارة المقاعد والوسوم للاختصاصات الـ 32
              </h2>
              <p className="text-xs text-slate-500">
                أي تغيير في عدد المقاعد يعيد تشغيل خوارزمية التوزيع تلقائياً ولحظياً.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <span className="font-mono-tabular text-slate-800">
                إجمالي المقاعد: {allocation.totalSeats}
              </span>
              <span className="font-mono-tabular text-teal-700">
                المشغولة: {allocation.filledSeats}
              </span>
              <span className="font-mono-tabular text-slate-600">
                الشاغرة: {Math.max(0, allocation.totalSeats - allocation.filledSeats - allocation.heldSeats)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3 py-2.5 font-semibold w-12">ت</th>
                    <th className="px-3 py-2.5 font-semibold">الاختصاص</th>
                    <th className="px-3 py-2.5 font-semibold w-44">عدد المقاعد</th>
                    <th className="px-3 py-2.5 font-semibold w-24">المشغولة</th>
                    <th className="px-3 py-2.5 font-semibold w-24">الشاغر</th>
                    <th className="px-3 py-2.5 font-semibold">الوسوم العرضية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.specialties.map((spec) => {
                    const filled = (allocation.bySpecialtyId[spec.id] || []).length;
                    const rem = allocation.remainingSeatsBySpecialty[spec.id] ?? 0;
                    const held = allocation.heldSeatsBySpecialty[spec.id] ?? 0;
                    const trialDiff = isTrialMode ? trialDiffBySpecId.get(spec.id) : undefined;

                    return (
                      <tr
                        key={spec.id}
                        className={
                          trialDiff
                            ? 'bg-amber-50/45 hover:bg-amber-50/80'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                          {String(spec.order).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{spec.name}</span>
                            {trialDiff && (
                              <span className="rounded border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-950">
                                الأصل: {trialDiff.originalSeats} ({trialDiff.delta > 0 ? `+${trialDiff.delta}` : trialDiff.delta})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canManageSeats || spec.seats <= 0}
                              onClick={() =>
                                onUpdateSpecialtySeats(spec.id, Math.max(0, spec.seats - 1))
                              }
                              aria-label={`إنقاص مقاعد ${spec.name}`}
                              className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              disabled={!canManageSeats}
                              aria-label={`عدد مقاعد ${spec.name}`}
                              value={spec.seats}
                              onChange={(e) => {
                                const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                onUpdateSpecialtySeats(spec.id, val);
                              }}
                              className={`w-16 rounded border px-2 py-1 text-center font-mono-tabular text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500 ${
                                trialDiff
                                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                                  : 'border-slate-300 text-slate-900'
                              }`}
                            />
                            <button
                              type="button"
                              disabled={!canManageSeats}
                              onClick={() => onUpdateSpecialtySeats(spec.id, spec.seats + 1)}
                              aria-label={`زيادة مقاعد ${spec.name}`}
                              className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular font-semibold text-teal-700">
                          {filled}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                          {rem}
                          {held > 0 && (
                            <span className="mr-1 text-amber-700">(+{held} تعادل)</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ALL_SPECIALTY_TAGS.map((tag) => {
                              const active = spec.tags.includes(tag);
                              const st = getTagStyle(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  disabled={!canManageSeats}
                                  onClick={() => onToggleSpecialtyTag(spec.id, tag)}
                                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                    active
                                      ? st.className
                                      : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
                                  }`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Reports & Audit Logs */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  تصدير النتائج النهائية Excel
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  ملف Excel متعدد الأوراق يحتوي على ملخص الاختصاصات، النتائج التفصيلية، وقائمة
                  الاحتياط.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  exportResultsExcel(state.specialties, state.doctors, allocation)
                }
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>تحميل النتائج (.xlsx)</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  التقرير الرسمي للطباعة PDF
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  تنسيق رسمي خاص بدائرة صحة كركوك جاهز للطباعة أو الحفظ بصيغة PDF مع التواقيع.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPrint}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-4 w-4" />
                <span>معاينة وطباعة PDF</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  جدول الحسابات وكلمات المرور
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  تصدير أسماء المستخدمين وكلمات المرور الفردية لجميع الأطباء لتوزيعها رسمياً.
                </p>
              </div>
              <button
                type="button"
                disabled={!canManageDoctors}
                onClick={() => exportCredentialsExcel(state.doctors)}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>
                  {canManageDoctors
                    ? 'تصدير الحسابات (.xlsx)'
                    : 'مقفل — يتطلب صلاحية إدارة الأطباء'}
                </span>
              </button>
            </div>
          </div>

          {/* Audit Logs */}
          {!canViewAuditLogs ? (
            <section className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <Lock className="mx-auto h-6 w-6 text-slate-400" />
              <h2 className="font-display text-base font-bold text-slate-900">
                سجل التدقيق والحركات (Audit Logs) محجوب
              </h2>
              <p className="text-xs text-slate-600">
                لا يملك حسابك الإداري صلاحية الاطلاع على سجل العمليات والرقابة.
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    سجل التدقيق والحركات (Audit Logs)
                  </h2>
                  <p className="text-xs text-slate-500">
                    توثيق زمني لجميع تعديلات الأطباء وحركات الإدارة.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="بحث في السجل..."
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-teal-700 focus:bg-white focus:outline-none"
                  />
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    {(
                      [
                        ['all', 'الكل'],
                        ['admin', 'الإدارة'],
                        ['doctor', 'الأطباء'],
                        ['system', 'النظام'],
                      ] as const
                    ).map(([rk, lbl]) => (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => setLogRoleFilter(rk)}
                        className={`rounded px-2.5 py-1 text-xs font-medium ${
                          logRoleFilter === rk
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-2.5 font-semibold w-44">التاريخ والوقت</th>
                      <th className="px-4 py-2.5 font-semibold w-28">الجهة</th>
                      <th className="px-4 py-2.5 font-semibold w-44">المنفّذ</th>
                      <th className="px-4 py-2.5 font-semibold">التفاصيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono-tabular text-slate-500">
                          {new Date(log.timestamp).toLocaleString('ar-IQ', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">
                          {log.actorRole === 'admin'
                            ? 'الإدارة'
                            : log.actorRole === 'doctor'
                              ? 'طبيب'
                              : 'النظام'}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {log.actorName}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'testsuite' && (
        <TestSuitePanel
          state={state}
          hasTieHandler={typeof onResolveTie === 'function'}
          hasSubmissionHandler={typeof onToggleSubmission === 'function'}
          hasFinalizeHandler={typeof onToggleFinalized === 'function'}
          hasPrintHandler={typeof onOpenPrint === 'function'}
        />
      )}

      {activeTab === 'admins' && canManageAdmins && (
        <AdminUsersPanel
          adminUsers={state.adminUsers ?? []}
          currentSession={adminSession}
          onSaveAdminUser={onSaveAdminUser}
          onToggleAdminUserStatus={onToggleAdminUserStatus}
          onDeleteAdminUser={onDeleteAdminUser}
          onNotice={setStatusNotice}
        />
      )}

      {activeTab === 'danger' && canResetSystem && (
        <DangerZonePanel
          state={state}
          onVerifyAdminPassword={onVerifyAdminPasswordForAction}
          onExecuteDangerReset={onExecuteDangerReset}
          onNotice={setStatusNotice}
        />
      )}

      {/* Modals */}
      <DoctorEditModal
        isOpen={isEditModalOpen}
        doctor={editingDoctor}
        nextSeq={nextSeq}
        specialties={state.specialties}
        onClose={() => setIsEditModalOpen(false)}
        onSave={onSaveDoctor}
      />

      <DoctorDeactivateModal
        target={statusModalTarget}
        onClose={() => setStatusModalTarget(null)}
        onConfirm={async (doctorId, nextIsActive, reason) => {
          const res = await onSetDoctorActiveStatus(doctorId, nextIsActive, reason);
          if (res.ok) {
            const docName = doctorMap.get(doctorId)?.fullName ?? 'الطبيب';
            setStatusNotice({
              type: 'success',
              text: nextIsActive
                ? `تمت إعادة تفعيل حساب الطبيب (${docName}) وإرجاعه إلى المفاضلة التلقائية بنجاح.`
                : `تم إلغاء تفعيل حساب الطبيب (${docName}) واستبعاده من التوزيع وإعادة احتساب المقاعد فوراً.`,
            });
          }
          return res;
        }}
      />

      <JsonPasteModal
        isOpen={isJsonModalOpen}
        onClose={() => setIsJsonModalOpen(false)}
        specialties={state.specialties}
        onImportDoctors={(docs) => {
          onImportDoctorsList(docs, 'مصفوفة JSON');
          setStatusNotice({
            type: 'success',
            text: `تم استيراد ${docs.length} طبيباً من JSON وتحديث التوزيع العام فوراً.`,
          });
        }}
      />

      <TrialSeatsModal
        action={trialModalAction}
        summary={trialSummary}
        onClose={() => setTrialModalAction(null)}
        onConfirm={async (action) => {
          const res =
            action === 'revert'
              ? await onRevertTrialMode()
              : await onApproveTrialMode();
          if (res.ok) {
            setStatusNotice({
              type: 'success',
              text:
                action === 'revert'
                  ? 'تم إلغاء الوضع التجريبي واسترجاع جميع المقاعد الأصلية للـ 32 اختصاصاً وتحديث النتائج الحية للجميع.'
                  : 'تم اعتماد أعداد المقاعد التجريبية نهائياً كأعداد رسمية وإغلاق الوضع التجريبي بنجاح.',
            });
          }
          return res;
        }}
      />
    </div>
  );
};
