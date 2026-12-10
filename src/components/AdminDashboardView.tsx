import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  FileSpreadsheet,
  FileJson,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Search,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Edit3,
  LogOut,
  Upload,
  CloudUpload,
  RefreshCw,
  UserCog,
  UserX,
  UserCheck,
  FlaskConical,
  ListChecks,
  LayoutDashboard,
  Users,
  SlidersHorizontal,
  Settings,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  X,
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
import { AdminOverviewTab } from './AdminOverviewTab';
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
} from '../utils/adminRbac';
import {
  AdminDashboardTabId,
  getAccessibleAdminTabs,
  getAdminSectionAccess,
  resolveActiveAdminTab,
} from '../utils/adminTabs';
import {
  computeTrialSeatDiffs,
  isTrialModeActive,
} from '../utils/trialSeatsMode';
import {
  MIN_ALLOWED_PREFERENCES,
  resolveMinPreferences,
  validateMinPreferencesInput,
} from '../utils/allocationViews';
import { validateSpecialtyInput } from '../utils/specialtyManagement';
import {
  formatDeadlineDisplayAr,
  formatIsoToLocalDateTimeInput,
  sanitizeSubmissionDeadline,
} from '../utils/submissionDeadline';
import { OfficialReportSortMode } from '../utils/officialPrintReport';

interface AdminDashboardViewProps {
  state: SystemState;
  allocation: AllocationResult;
  adminSession: AdminSession | null;
  adminSessionNotice: string | null;
  onClearSessionNotice: () => void;
  onLoginMainAdmin: (
    enteredPassword: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onLoginSubAdmin: (
    username: string,
    password: string,
    rememberMe?: boolean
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
  onAddSpecialty: (
    name: string,
    seats: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSpecialtyDetails: (
    specId: string,
    name: string,
    seats: number
  ) => Promise<{ ok: boolean; error?: string }>;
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
  onResetDoctorSessionAndDevices: (
    doctorId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteDoctor: (doctorId: string) => void;
  onImportDoctorsList: (doctors: Doctor[], sourceLabel: string) => void;
  onRestoreFullState: (newState: SystemState) => void;
  onResetToDefaults: () => void;
  onOpenPrint: (sortMode?: OfficialReportSortMode) => void;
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

const TAB_ICONS: Record<AdminDashboardTabId, React.ReactNode> = {
  overview: <LayoutDashboard className="h-4 w-4 shrink-0" />,
  doctors: <Users className="h-4 w-4 shrink-0" />,
  seats: <SlidersHorizontal className="h-4 w-4 shrink-0" />,
  settings: <Settings className="h-4 w-4 shrink-0" />,
  audit: <ShieldAlert className="h-4 w-4 shrink-0" />,
};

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
  onAddSpecialty,
  onUpdateSpecialtyDetails,
  onStartTrialMode,
  onRevertTrialMode,
  onApproveTrialMode,
  onUpdateMinPreferences,
  onUpdateSubmissionDeadline,
  onInspectDoctor,
  onGenerateAllPasswords,
  onSaveDoctor,
  onSetDoctorActiveStatus,
  onResetDoctorSessionAndDevices,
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
  const [rememberMe, setRememberMe] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminDashboardTabId>('overview');
  const [isSeedingCloud, setIsSeedingCloud] = useState(false);
  const [isSyncingDoctors, setIsSyncingDoctors] = useState(false);
  const [showTestSuite, setShowTestSuite] = useState(false);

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
  const [docStatusFilter, setDocStatusFilter] = useState<
    'all' | 'accepted' | 'waitlist' | 'tie_pending'
  >('all');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pageSize, setPageSize] = useState<number>(50);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [statusModalTarget, setStatusModalTarget] =
    useState<DoctorStatusModalTarget | null>(null);
  const [resettingDoctorId, setResettingDoctorId] = useState<string | null>(null);

  // Modals & confirmations
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRegenPass, setConfirmRegenPass] = useState(false);
  const [isStartingTrial, setIsStartingTrial] = useState(false);
  const [trialModalAction, setTrialModalAction] = useState<TrialModalAction>(null);

  // Add / Edit Specialty Modal state
  const [specialtyModalMode, setSpecialtyModalMode] = useState<'add' | 'edit' | null>(
    null
  );
  const [editingSpecialtyId, setEditingSpecialtyId] = useState<string | null>(null);
  const [specialtyNameInput, setSpecialtyNameInput] = useState('');
  const [specialtySeatsInput, setSpecialtySeatsInput] = useState('1');
  const [specialtyModalError, setSpecialtyModalError] = useState<string | null>(null);
  const [isSavingSpecialty, setIsSavingSpecialty] = useState(false);

  const openAddSpecialtyModal = () => {
    setSpecialtyModalMode('add');
    setEditingSpecialtyId(null);
    setSpecialtyNameInput('');
    setSpecialtySeatsInput('1');
    setSpecialtyModalError(null);
  };

  const openEditSpecialtyModal = (spec: { id: string; name: string; seats: number }) => {
    setSpecialtyModalMode('edit');
    setEditingSpecialtyId(spec.id);
    setSpecialtyNameInput(spec.name);
    setSpecialtySeatsInput(String(spec.seats));
    setSpecialtyModalError(null);
  };

  const closeSpecialtyModal = () => {
    if (isSavingSpecialty) return;
    setSpecialtyModalMode(null);
    setEditingSpecialtyId(null);
    setSpecialtyModalError(null);
  };

  const maxAllowedPreferences = Math.max(1, state.specialties.length);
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
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Audit log filter
  const [logSearch, setLogSearch] = useState('');
  const [logRoleFilter, setLogRoleFilter] = useState<
    'all' | AuditLogEntry['actorRole'] | 'intruder'
  >('all');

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

  // RBAC section & tab access
  const access = useMemo(() => getAdminSectionAccess(adminSession), [adminSession]);
  const accessibleTabs = useMemo(
    () => getAccessibleAdminTabs(adminSession),
    [adminSession]
  );
  const effectiveActiveTab = useMemo(
    () => resolveActiveAdminTab(adminSession, activeTab),
    [adminSession, activeTab]
  );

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

  // Automatically select first accessible tab whenever session or permissions change
  useEffect(() => {
    if (!adminSession) {
      setActiveTab('overview');
      return;
    }
    const nextTab = resolveActiveAdminTab(adminSession, activeTab);
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  }, [adminSession, activeTab]);

  // Never keep doctor passwords visible if permission is absent/revoked
  useEffect(() => {
    if (!access.canManageDoctors && showPasswords) {
      setShowPasswords(false);
    }
  }, [access.canManageDoctors, showPasswords]);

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
      const res = await onLoginMainAdmin(entered, rememberMe);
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
      const res = await onLoginSubAdmin(subAdminUsername, subAdminPassword, rememberMe);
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
                إخفاء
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

              <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100/70 transition-colors">
                <input
                  type="checkbox"
                  data-testid="admin-remember-me-checkbox"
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

              <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100/70 transition-colors">
                <input
                  type="checkbox"
                  data-testid="subadmin-remember-me-checkbox"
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

  const intruderAlerts = useMemo(
    () =>
      state.auditLogs.filter(
        (log) =>
          log.actionType === 'INTRUDER_ALERT' ||
          log.actionType === 'MULTI_DEVICE_ALERT'
      ),
    [state.auditLogs]
  );

  // Filtered audit logs
  const filteredLogs = state.auditLogs.filter((log) => {
    if (logRoleFilter === 'intruder') {
      if (
        log.actionType !== 'INTRUDER_ALERT' &&
        log.actionType !== 'MULTI_DEVICE_ALERT'
      ) {
        return false;
      }
    } else if (logRoleFilter !== 'all' && log.actorRole !== logRoleFilter) {
      return false;
    }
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

  const getTabBadge = (tabId: AdminDashboardTabId): string | null => {
    switch (tabId) {
      case 'doctors':
        return inactiveDoctorsList.length > 0
          ? `${activeDoctorsList.length}·${inactiveDoctorsList.length}`
          : String(activeDoctorsList.length);
      case 'seats':
        if (allocation.conflicts.length > 0) {
          return `${allocation.conflicts.length} تعادل`;
        }
        return isTrialMode ? 'تجريبي' : String(state.specialties.length);
      case 'audit':
        return access.canViewAuditLogs ? String(state.auditLogs.length) : null;
      default:
        return null;
    }
  };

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
              {access.isMainAdmin
                ? `كامل الصلاحيات (${ALL_ADMIN_PERMISSIONS.length} / ${ALL_ADMIN_PERMISSIONS.length})`
                : `الصلاحيات: ${adminSession.permissions.length} / ${ALL_ADMIN_PERMISSIONS.length}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              onLogoutAdmin();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>خروج من الإدارة</span>
          </button>
        </div>
      </div>

      {/* Responsive 5-Tab RBAC Navigation Bar */}
      <nav
        aria-label="أقسام لوحة الإدارة"
        data-testid="admin-tabs-bar"
        className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs"
      >
        <div
          role="tablist"
          aria-label="تبويبات لوحة الإدارة"
          className="flex items-center gap-1.5 overflow-x-auto scroll-smooth pb-0.5 sm:pb-0"
        >
          {accessibleTabs.map((tab) => {
            const isSelected = effectiveActiveTab === tab.id;
            const badge = getTabBadge(tab.id);
            const hasConflictBadge =
              tab.id === 'seats' && allocation.conflicts.length > 0;
            const hasTrialBadge = tab.id === 'seats' && isTrialMode && !hasConflictBadge;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`admin-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab.tone === 'danger'
                    ? isSelected
                      ? 'bg-red-700 text-white shadow-xs'
                      : 'text-red-700 hover:bg-red-50 hover:text-red-900'
                    : tab.tone === 'teal'
                      ? isSelected
                        ? 'bg-teal-800 text-white shadow-xs'
                        : 'text-teal-800 hover:bg-teal-50 hover:text-teal-950'
                      : isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {TAB_ICONS[tab.id]}
                <span>{tab.label}</span>
                {badge && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : hasConflictBadge || hasTrialBadge
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Persistent Live Trial Mode Banner when active */}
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
                    {trialSummary.changedCount} اختصاصاً مُعدّلاً ·{' '}
                    {trialSummary.totalOriginalSeats} ← {trialSummary.totalCurrentSeats} مقعداً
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

            {access.canManageSeats && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {effectiveActiveTab !== 'seats' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('seats')}
                    className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                  >
                    الانتقال لتعديل المقاعد
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTrialModalAction('revert')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600 bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrialModalAction('approve')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>اعتماد التعديل التجريبي نهائياً</span>
                </button>
              </div>
            )}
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

      {/* ===================================================================== */}
      {/* TAB 1: نظرة عامة والنتائج (Overview, Controls, Countdown, Excel, A4) */}
      {/* ===================================================================== */}
      {effectiveActiveTab === 'overview' && access.canViewOverview && (
        <AdminOverviewTab
          state={state}
          allocation={allocation}
          canApproveResults={access.canApproveResults}
          canToggleTags={access.canToggleTags}
          canManageDoctors={access.canManageDoctors}
          canResolveTies={access.canResolveTies}
          deadlineInput={deadlineInput}
          onDeadlineInputChange={setDeadlineInput}
          isSavingDeadline={isSavingDeadline}
          deadlineNotice={deadlineNotice}
          onClearDeadlineNotice={() => setDeadlineNotice(null)}
          onSetDeadlineError={(msg) => setDeadlineNotice({ type: 'error', text: msg })}
          onSaveDeadline={async (iso) => {
            setIsSavingDeadline(true);
            try {
              const res = await onUpdateSubmissionDeadline(iso);
              if (res.ok) {
                setDeadlineNotice({
                  type: 'success',
                  text: state.settings.submissionOpen
                    ? `تم حفظ موعد الإغلاق التلقائي (${formatDeadlineDisplayAr(iso)}) وتفعيل شريط العدّاد التنازلي للجميع.`
                    : `تم حفظ موعد الإغلاق التلقائي (${formatDeadlineDisplayAr(iso)}). سيظهر العدّاد التنازلي فور فتح نافذة التقديم.`,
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
          onCancelDeadline={async () => {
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
          onToggleSubmission={onToggleSubmission}
          onToggleFinalized={onToggleFinalized}
          onToggleShowTags={onToggleShowTags}
          onOpenPrint={onOpenPrint}
          onGoToSeatsTab={() => setActiveTab('seats')}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 2: الأطباء وكلمات المرور (Doctors, Passwords, Preferences, Sync)   */}
      {/* ===================================================================== */}
      {effectiveActiveTab === 'doctors' &&
        (access.canManageDoctors || access.canViewDoctorPreferences) && (
          <div className="space-y-4" data-testid="admin-tab-panel-doctors">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
              {/* Row 1: Account Activity Filter + Password/Add Controls (RBAC-gated) */}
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

                {access.canManageDoctors && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPasswords((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {showPasswords ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>{showPasswords ? 'إخفاء كلمات المرور' : 'إظهار كلمات المرور'}</span>
                    </button>

                    {!confirmRegenPass ? (
                      <button
                        type="button"
                        onClick={() => setConfirmRegenPass(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                      onClick={() => exportCredentialsExcel(state.doctors)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>تصدير الحسابات Excel (.xlsx)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingDoctor(null);
                        setIsEditModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة طبيب</span>
                    </button>
                  </div>
                )}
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
                        {access.canManageDoctors && (
                          <th className="px-3 py-2.5 font-semibold">كلمة المرور</th>
                        )}
                        <th className="px-3 py-2.5 font-semibold">القبول / الحالة</th>
                        {access.canManageDoctors && (
                          <th className="px-3 py-2.5 font-semibold w-44">إجراءات</th>
                        )}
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
                                {access.canViewDoctorPreferences ? (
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
                                {(doc.knownDevices?.length ?? 0) > 1 && (
                                  <span
                                    title={`تم تسجيل الدخول من ${doc.knownDevices!.length} أجهزة مختلفة`}
                                    className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-800"
                                  >
                                    {doc.knownDevices!.length} أجهزة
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
                            <td
                              dir="ltr"
                              className="px-3 py-2.5 font-mono-tabular text-right text-slate-700"
                            >
                              {doc.username}
                            </td>
                            {access.canManageDoctors && (
                              <td
                                dir="ltr"
                                className="px-3 py-2.5 font-mono-tabular text-right text-slate-800"
                              >
                                {showPasswords ? doc.password : '••••••••'}
                              </td>
                            )}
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
                            {access.canManageDoctors && (
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDoctor(doc);
                                      setIsEditModalOpen(true);
                                    }}
                                    aria-label={`تعديل ${doc.fullName}`}
                                    className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`reset-session-devices-${doc.id}`}
                                    disabled={resettingDoctorId === doc.id}
                                    onClick={async () => {
                                      setResettingDoctorId(doc.id);
                                      try {
                                        const res = await onResetDoctorSessionAndDevices(
                                          doc.id
                                        );
                                        if (res.ok) {
                                          setStatusNotice({
                                            type: 'success',
                                            text: `تم فك الحظر وإعادة ضبط الجلسة والأجهزة لحساب (${doc.fullName}) بنجاح.`,
                                          });
                                        } else {
                                          setStatusNotice({
                                            type: 'error',
                                            text:
                                              res.error ??
                                              'تعذر إعادة ضبط الجلسة والأجهزة.',
                                          });
                                        }
                                      } finally {
                                        setResettingDoctorId(null);
                                      }
                                    }}
                                    title="فك الحظر وإعادة تفعيل الحساب وتصفير الجلسات والأجهزة المسجلة"
                                    className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 transition-colors hover:bg-teal-700 hover:text-white disabled:opacity-45 whitespace-nowrap shrink-0"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>
                                      {resettingDoctorId === doc.id
                                        ? 'جارٍ الضبط...'
                                        : 'إعادة ضبط الجلسة والأجهزة'}
                                    </span>
                                  </button>
                                  {active ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStatusModalTarget({
                                          doctor: doc,
                                          action: 'deactivate',
                                          allocation: alloc,
                                        })
                                      }
                                      aria-label={`إلغاء تفعيل حساب ${doc.fullName}`}
                                      className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-700 hover:text-white whitespace-nowrap shrink-0"
                                    >
                                      <UserX className="h-3.5 w-3.5" />
                                      <span>إلغاء تفعيل الحساب</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStatusModalTarget({
                                          doctor: doc,
                                          action: 'reactivate',
                                        })
                                      }
                                      aria-label={`إعادة تفعيل حساب ${doc.fullName}`}
                                      className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-700 hover:text-white whitespace-nowrap shrink-0"
                                    >
                                      <UserCheck className="h-3.5 w-3.5" />
                                      <span>إعادة تفعيل الحساب</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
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

            {/* Cloud Sync & Doctor Data Import Section (RBAC: manage_doctors) */}
            {access.canManageDoctors && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    استيراد بيانات الأطباء والمزامنة السحابية (JSON / Excel)
                  </h2>
                  <p className="text-xs text-slate-500">
                    يمكنك مزامنة الأطباء الجدد دون المساس برغبات وكلمات مرور الأطباء الحاليين، أو
                    استيراد قائمة أطباء عبر JSON أو Excel.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={isSyncingDoctors}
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
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-45"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${isSyncingDoctors ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {isSyncingDoctors ? 'جارٍ فحص ومزامنة الأطباء...' : 'مزامنة الأطباء الجدد'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSeedingCloud}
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
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45"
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
                    onClick={() => setIsJsonModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <FileJson className="h-4 w-4" />
                    <span>لصق / استيراد مصفوفة أطباء (JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                </div>
              </section>
            )}
          </div>
        )}

      {/* ===================================================================== */}
      {/* TAB 3: المقاعد والوضع التجريبي (32 Specialties, Trial Mode, Tie-Break) */}
      {/* ===================================================================== */}
      {effectiveActiveTab === 'seats' && (access.canManageSeats || access.canResolveTies) && (
        <div className="space-y-6" data-testid="admin-tab-panel-seats">
          {/* Manual Tie-Breaker Tool (RBAC: resolve_ties) */}
          {access.canResolveTies && (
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
                            onClick={() => onResolveTie(conflict.id, orderedIds)}
                            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            اعتماد الترتيب وكسر التعادل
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
                                    {access.canViewDoctorPreferences ? (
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
                                    المعدل:{' '}
                                    <span className="font-mono-tabular">
                                      {Number(doc.gpa.toFixed(5))}
                                    </span>{' '}
                                    · {doc.workplace} · {doc.residence}
                                    {doc.notes ? ` · ملاحظة: ${doc.notes}` : ''}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      moveTiedDoctor(
                                        conflict.id,
                                        conflict.tiedDoctorIds,
                                        idx,
                                        -1
                                      )
                                    }
                                    aria-label={`تقديم ${doc.fullName} في كسر التعادل`}
                                    className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === orderedIds.length - 1}
                                    onClick={() =>
                                      moveTiedDoctor(
                                        conflict.id,
                                        conflict.tiedDoctorIds,
                                        idx,
                                        1
                                      )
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
                              onClick={() => onResetTieResolution(cid)}
                              className="text-red-700 font-semibold hover:underline"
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
          )}

          {/* Live Trial Seats Mode & 32 Specialties Seats Table (RBAC: manage_seats) */}
          {access.canManageSeats && (
            <>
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
                          : `عند تفعيل الوضع التجريبي المباشر، يحفظ النظام تلقائياً نسخة احتياطية لأعداد المقاعد الأصلية (الـ ${state.specialties.length} اختصاصاً)، ثم تتيح لك تجربة تعديل المقاعد ومشاهدة أثرها الفوري لدى الأطباء والزوار مع إمكانية إلغائها أو اعتمادها نهائياً.`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {!isTrialMode ? (
                      <button
                        type="button"
                        data-testid="start-trial-seats-btn"
                        disabled={isStartingTrial}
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
                        className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-45 whitespace-nowrap"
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
                          onClick={() => setTrialModalAction('revert')}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>إلغاء الوضع التجريبي واسترجاع المقاعد الأصلية</span>
                        </button>
                        <button
                          type="button"
                          data-testid="open-trial-approve-btn"
                          onClick={() => setTrialModalAction('approve')}
                          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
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
                      <p className="text-[11px] font-medium text-slate-500">
                        المقاعد الأصلية المحفوظة
                      </p>
                      <p className="font-mono-tabular mt-0.5 text-base font-bold text-slate-900">
                        {trialSummary.totalOriginalSeats}
                      </p>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
                      <p className="text-[11px] font-medium text-slate-500">
                        المقاعد التجريبية الحالية
                      </p>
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
                      <p className="text-[11px] font-medium text-slate-500">
                        الاختصاصات المعدّلة
                      </p>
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
                    إدارة المقاعد والوسوم للاختصاصات ({state.specialties.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    أي تغيير في عدد المقاعد يعيد تشغيل خوارزمية التوزيع تلقائياً ولحظياً.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                    <span className="font-mono-tabular text-slate-800">
                      إجمالي المقاعد: {allocation.totalSeats}
                    </span>
                    <span className="font-mono-tabular text-teal-700">
                      المشغولة: {allocation.filledSeats}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      الشاغرة:{' '}
                      {Math.max(
                        0,
                        allocation.totalSeats - allocation.filledSeats - allocation.heldSeats
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="add-specialty-btn"
                    onClick={openAddSpecialtyModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-900 transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>+ إضافة اختصاص جديد</span>
                  </button>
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
                        const trialDiff = isTrialMode
                          ? trialDiffBySpecId.get(spec.id)
                          : undefined;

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
                                <button
                                  type="button"
                                  data-testid={`edit-specialty-${spec.id}`}
                                  onClick={() => openEditSpecialtyModal(spec)}
                                  title={`تعديل اختصاص ${spec.name}`}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 transition-colors"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>تعديل</span>
                                </button>
                                {trialDiff && (
                                  <span className="rounded border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-950">
                                    الأصل: {trialDiff.originalSeats} (
                                    {trialDiff.delta > 0
                                      ? `+${trialDiff.delta}`
                                      : trialDiff.delta}
                                    )
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={spec.seats <= 0}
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
                                  aria-label={`عدد مقاعد ${spec.name}`}
                                  value={spec.seats}
                                  onChange={(e) => {
                                    const val = Math.max(
                                      0,
                                      Math.floor(Number(e.target.value) || 0)
                                    );
                                    onUpdateSpecialtySeats(spec.id, val);
                                  }}
                                  className={`w-16 rounded border px-2 py-1 text-center font-mono-tabular text-xs font-bold ${
                                    trialDiff
                                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                                      : 'border-slate-300 text-slate-900'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateSpecialtySeats(spec.id, spec.seats + 1)
                                  }
                                  aria-label={`زيادة مقاعد ${spec.name}`}
                                  className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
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
                                      onClick={() => onToggleSpecialtyTag(spec.id, tag)}
                                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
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
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: الإعدادات والصلاحيات (Min Prefs, Change Admin Password, RBAC)   */}
      {/* ===================================================================== */}
      {effectiveActiveTab === 'settings' &&
        (access.canEditMinPreferences ||
          access.canChangeMainPassword ||
          access.canManageAdmins) && (
          <div className="space-y-6" data-testid="admin-tab-panel-settings">
            {/* Dynamic Min Preferences Card (RBAC: edit_min_preferences) */}
            {access.canEditMinPreferences && (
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
                        يحدد أقل عدد من الاختصاصات يجب على الطبيب اختياره قبل تفعيل زر حفظ الرغبات
                        في بوابة الطبيب (بين {MIN_ALLOWED_PREFERENCES} و {maxAllowedPreferences}{' '}
                        اختصاصاً).
                      </p>
                    </div>
                  </div>

                  <span
                    data-testid="admin-current-min-preferences-badge"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono-tabular text-xs font-bold text-teal-900 whitespace-nowrap shrink-0"
                  >
                    الحد الحالي: {currentMinPreferences} / {maxAllowedPreferences}
                  </span>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setMinPrefsNotice(null);
                    const check = validateMinPreferencesInput(
                      minPrefsInput,
                      maxAllowedPreferences
                    );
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
                        عدد الاختيارات المطلوبة كحد أدنى ({MIN_ALLOWED_PREFERENCES} –{' '}
                        {maxAllowedPreferences})
                      </label>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            isSavingMinPrefs ||
                            (Number(minPrefsInput) || currentMinPreferences) <=
                              MIN_ALLOWED_PREFERENCES
                          }
                          onClick={() => {
                            const cur = Number(minPrefsInput) || currentMinPreferences;
                            setMinPrefsInput(
                              String(Math.max(MIN_ALLOWED_PREFERENCES, Math.floor(cur) - 1))
                            );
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
                          max={maxAllowedPreferences}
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
                            (Number(minPrefsInput) || currentMinPreferences) >=
                              maxAllowedPreferences
                          }
                          onClick={() => {
                            const cur = Number(minPrefsInput) || currentMinPreferences;
                            setMinPrefsInput(
                              String(Math.min(maxAllowedPreferences, Math.floor(cur) + 1))
                            );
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
              </section>
            )}

            {/* Change Main Admin Password Card (Main Admin only) */}
            {access.canChangeMainPassword && (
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
                    {showChangePwds ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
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

            {/* Admin Users & RBAC Permissions Panel (RBAC: manage_admins) */}
            {access.canManageAdmins && (
              <AdminUsersPanel
                adminUsers={state.adminUsers ?? []}
                currentSession={adminSession}
                onSaveAdminUser={onSaveAdminUser}
                onToggleAdminUserStatus={onToggleAdminUserStatus}
                onDeleteAdminUser={onDeleteAdminUser}
                onNotice={setStatusNotice}
              />
            )}
          </div>
        )}

      {/* ===================================================================== */}
      {/* TAB 5: الرقابة والمسح (Audit Logs, Danger Zone, Restore, Test Suite)   */}
      {/* ===================================================================== */}
      {effectiveActiveTab === 'audit' &&
        (access.canViewAuditLogs || access.canResetSystem) && (
          <div className="space-y-6" data-testid="admin-tab-panel-audit">
            {/* Audit Logs (RBAC: view_audit_logs) */}
            {access.canViewAuditLogs && (
              <>
                <section
                  data-testid="intruder-alerts-panel"
                  className="rounded-xl border border-red-200 bg-white overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 bg-red-50/70 px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-100 text-red-700 border border-red-200">
                        <ShieldAlert className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-display text-base font-bold text-slate-900">
                            تنبيهات كشف الدخيل وتعدد الأجهزة
                          </h2>
                          <span className="rounded-full bg-red-600 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-white">
                            {intruderAlerts.length}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          رصد تلقائي لأي تسجيل دخول أو تعديل رغبات يتم من جهاز مرتبط مسبقاً بحساب طبيب آخر.
                        </p>
                      </div>
                    </div>
                  </div>

                  {intruderAlerts.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-slate-500">
                      لا توجد تنبيهات تعدد أجهزة أو محاولات دخول مشبوهة مسجلة حتى الآن.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                      <table className="w-full text-right text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-4 py-2.5 font-semibold">الحساب المتأثر</th>
                            <th className="px-4 py-2.5 font-semibold">
                              صاحب الجهاز المرتبط مسبقاً (المشتبه به)
                            </th>
                            <th className="px-4 py-2.5 font-semibold">درجة التطابق</th>
                            <th className="px-4 py-2.5 font-semibold">
                              الوقت وتفاصيل الجهاز
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {intruderAlerts.map((alert) => {
                            const meta = alert.metadata;
                            const isMultiDevice =
                              alert.actionType === 'MULTI_DEVICE_ALERT' ||
                              meta?.alertKind === 'multi_device';
                            const isConfirmed =
                              meta?.matchLevel === 'confirmed_device_id';
                            return (
                              <tr
                                key={alert.id}
                                className={
                                  isMultiDevice
                                    ? 'hover:bg-amber-50/40'
                                    : 'hover:bg-red-50/30'
                                }
                              >
                                <td className="px-4 py-2.5 font-bold text-slate-900">
                                  {meta?.affectedDoctorName ?? alert.actorName}
                                </td>
                                <td className="px-4 py-2.5 font-bold">
                                  {isMultiDevice ? (
                                    <span className="text-amber-900">
                                      نفس الطبيب ({meta?.previousDeviceName ?? 'جهاز سابق'} ←{' '}
                                      {meta?.newDeviceName ?? meta?.deviceLabel ?? 'جهاز جديد'})
                                    </span>
                                  ) : (
                                    <span className="text-red-800">
                                      {meta?.suspectedDoctorName ?? 'غير محدد'}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                                      isMultiDevice
                                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                                        : isConfirmed
                                          ? 'border-red-300 bg-red-100 text-red-900'
                                          : 'border-orange-300 bg-orange-100 text-orange-900'
                                    }`}
                                  >
                                    {meta?.matchLabel ??
                                      (isMultiDevice
                                        ? 'تعدد أجهزة لنفس الطبيب'
                                        : 'كشف دخيل محتمل')}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-slate-600">
                                  <div className="space-y-0.5">
                                    <div className="font-mono-tabular text-slate-700">
                                      {new Date(alert.timestamp).toLocaleString('ar-IQ', {
                                        year: 'numeric',
                                        month: '2-digit',
                                        day: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {meta?.deviceLabel ?? alert.summary}
                                      {meta?.ipAddress ? ` · IP: ${meta.ipAddress}` : ''}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      سجل التدقيق والعمليات (Audit Logs)
                    </h2>
                    <p className="text-xs text-slate-500">
                      توثيق زمني لجميع تعديلات الأطباء وحركات الإدارة ({state.auditLogs.length}{' '}
                      حركة).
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
                          ['intruder', 'تنبيهات الدخيل'],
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
              </>
            )}

            {/* Danger Zone Reset & Restore (RBAC: reset_system) */}
            {access.canResetSystem && (
              <>
                <DangerZonePanel
                  state={state}
                  onVerifyAdminPassword={onVerifyAdminPasswordForAction}
                  onExecuteDangerReset={onExecuteDangerReset}
                  onNotice={setStatusNotice}
                />

                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      استعادة نسخة احتياطية وإعادة الضبط الافتراضي
                    </h2>
                    <p className="text-xs text-slate-500">
                      استعادة نسخة احتياطية كاملة (JSON) أو إعادة تهيئة البيانات الافتراضية للنظام.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => jsonBackupInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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

                    {!confirmReset ? (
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
                    )}
                  </div>
                </section>
              </>
            )}

            {/* System Automated Verification Suite (Collapsible Diagnostic Tool) */}
            {(access.isMainAdmin || access.canViewAuditLogs) && (
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTestSuite((prev) => !prev)}
                  aria-expanded={showTestSuite}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-right hover:bg-slate-50"
                >
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                      فحص النظام الآلي (Test Suite)
                    </h2>
                    <p className="text-xs text-slate-500">
                      أداة تشخيصية للتحقق من سلامة محرك المفاضلة والتوزيع والبيانات دون أي تعديل.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 shrink-0">
                    <span>{showTestSuite ? 'إخفاء الفحص' : 'عرض أداة الفحص'}</span>
                    {showTestSuite ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                {showTestSuite && (
                  <div className="border-t border-slate-200 p-5">
                    <TestSuitePanel
                      state={state}
                      hasTieHandler={typeof onResolveTie === 'function'}
                      hasSubmissionHandler={typeof onToggleSubmission === 'function'}
                      hasFinalizeHandler={typeof onToggleFinalized === 'function'}
                      hasPrintHandler={typeof onOpenPrint === 'function'}
                    />
                  </div>
                )}
              </section>
            )}
          </div>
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
                  ? `تم إلغاء الوضع التجريبي واسترجاع جميع المقاعد الأصلية للاختصاصات (${state.specialties.length}) وتحديث النتائج الحية للجميع.`
                  : 'تم اعتماد أعداد المقاعد التجريبية نهائياً كأعداد رسمية وإغلاق الوضع التجريبي بنجاح.',
            });
          }
          return res;
        }}
      />

      {specialtyModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="specialty-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                  {specialtyModalMode === 'add' ? (
                    <Plus className="h-4 w-4" />
                  ) : (
                    <Edit3 className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3
                    id="specialty-modal-title"
                    className="font-display text-sm font-bold text-slate-900"
                  >
                    {specialtyModalMode === 'add'
                      ? 'إضافة اختصاص طبي جديد'
                      : 'تعديل بيانات الاختصاص'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {specialtyModalMode === 'add'
                      ? 'يُضاف فوراً إلى قاعدة البيانات وينعكس على جميع الواجهات.'
                      : 'تحديث الاسم أو عدد المقاعد عبر updateDoc بأمان تام.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSpecialtyModal}
                disabled={isSavingSpecialty}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSpecialtyModalError(null);
                const check = validateSpecialtyInput(
                  { name: specialtyNameInput, seats: specialtySeatsInput },
                  state.specialties,
                  specialtyModalMode === 'edit' ? (editingSpecialtyId ?? undefined) : undefined
                );
                if (!check.valid) {
                  setSpecialtyModalError(check.error);
                  return;
                }
                setIsSavingSpecialty(true);
                try {
                  const res =
                    specialtyModalMode === 'add'
                      ? await onAddSpecialty(check.name, check.seats)
                      : await onUpdateSpecialtyDetails(
                          editingSpecialtyId!,
                          check.name,
                          check.seats
                        );
                  if (res.ok) {
                    setStatusNotice({
                      type: 'success',
                      text:
                        specialtyModalMode === 'add'
                          ? `تمت إضافة الاختصاص الجديد "${check.name}" بعدد (${check.seats}) مقعداً وتحديث كافة القوائم.`
                          : `تم تحديث بيانات اختصاص "${check.name}" (${check.seats} مقعداً) بنجاح.`,
                    });
                    setSpecialtyModalMode(null);
                    setEditingSpecialtyId(null);
                  } else {
                    setSpecialtyModalError(
                      res.error ?? 'تعذر حفظ بيانات الاختصاص.'
                    );
                  }
                } finally {
                  setIsSavingSpecialty(false);
                }
              }}
              className="p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="specialty-name-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  اسم الاختصاص الجديد
                </label>
                <input
                  id="specialty-name-input"
                  data-testid="specialty-name-input"
                  type="text"
                  value={specialtyNameInput}
                  onChange={(e) => {
                    setSpecialtyNameInput(e.target.value);
                    setSpecialtyModalError(null);
                  }}
                  placeholder="مثال: طب الطوارئ والحالات الحرجة"
                  disabled={isSavingSpecialty}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="specialty-seats-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    عدد المقاعد المخصصة (0 فأكثر)
                  </label>
                  {specialtyModalMode === 'edit' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSpecialtySeatsInput('0');
                        setSpecialtyModalError(null);
                      }}
                      disabled={isSavingSpecialty}
                      className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      تصفير المقاعد (0)
                    </button>
                  )}
                </div>
                <input
                  id="specialty-seats-input"
                  data-testid="specialty-seats-input"
                  type="number"
                  min={0}
                  step={1}
                  dir="ltr"
                  value={specialtySeatsInput}
                  onChange={(e) => {
                    setSpecialtySeatsInput(e.target.value);
                    setSpecialtyModalError(null);
                  }}
                  disabled={isSavingSpecialty}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-center font-mono-tabular text-sm font-bold text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              {specialtyModalError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                  <span>{specialtyModalError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeSpecialtyModal}
                  disabled={isSavingSpecialty}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  data-testid="save-specialty-modal-btn"
                  disabled={isSavingSpecialty}
                  className="rounded-lg bg-teal-800 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-45"
                >
                  {isSavingSpecialty
                    ? 'جارٍ الحفظ...'
                    : specialtyModalMode === 'add'
                      ? 'حفظ وإضافة الاختصاص'
                      : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
