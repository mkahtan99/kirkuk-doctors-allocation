import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AdminPermission,
  AdminSession,
  AdminUser,
} from '../types/allocation';
import {
  ADMIN_PERMISSION_MAP,
  ADMIN_PERMISSION_META,
  ADMIN_ROLE_PRESETS,
  AdminUserDraftInput,
  generateAdminUserPassword,
  normalizeAdminPermissions,
} from '../utils/adminRbac';

interface AdminUsersPanelProps {
  adminUsers: AdminUser[];
  currentSession: AdminSession;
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
  onNotice: (notice: { type: 'success' | 'error'; text: string }) => void;
}

const DEFAULT_DRAFT: AdminUserDraftInput = {
  fullName: '',
  roleTitle: '',
  username: '',
  password: '',
  isActive: true,
  permissions: ['view_only'],
};

function arePermissionSetsEqual(a: AdminPermission[], b: AdminPermission[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

export const AdminUsersPanel: React.FC<AdminUsersPanelProps> = ({
  adminUsers,
  currentSession,
  onSaveAdminUser,
  onToggleAdminUserStatus,
  onDeleteAdminUser,
  onNotice,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AdminUserDraftInput>(DEFAULT_DRAFT);
  const [showDraftPassword, setShowDraftPassword] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const activeCount = useMemo(
    () => adminUsers.filter((u) => u.isActive).length,
    [adminUsers]
  );

  const openCreateForm = () => {
    setEditingUserId(null);
    setDraft({
      fullName: '',
      roleTitle: 'عضو لجنة التوزيع',
      username: '',
      password: generateAdminUserPassword(),
      isActive: true,
      permissions: ['view_only'],
    });
    setShowDraftPassword(true);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (user: AdminUser) => {
    setEditingUserId(user.id);
    setDraft({
      fullName: user.fullName,
      roleTitle: user.roleTitle,
      username: user.username,
      password: user.password,
      isActive: user.isActive,
      permissions: normalizeAdminPermissions(user.permissions),
    });
    setShowDraftPassword(false);
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (isSaving) return;
    setIsFormOpen(false);
    setEditingUserId(null);
    setFormError(null);
  };

  const togglePermission = (perm: AdminPermission) => {
    setDraft((prev) => {
      const exists = prev.permissions.includes(perm);
      const next = exists
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm];
      return { ...prev, permissions: next };
    });
    if (formError) setFormError(null);
  };

  const applyPreset = (permissions: AdminPermission[]) => {
    setDraft((prev) => ({
      ...prev,
      permissions: [...permissions],
    }));
    if (formError) setFormError(null);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      onNotice({
        type: 'error',
        text: 'تعذر النسخ التلقائي إلى الحافظة. يمكنك نسخ النص يدوياً.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      const result = await onSaveAdminUser(draft, editingUserId ?? undefined);
      if (result.ok) {
        onNotice({
          type: 'success',
          text: editingUserId
            ? `تم تحديث بيانات وصلاحيات المشرف "${draft.fullName.trim()}" بنجاح.`
            : `تم إنشاء الحساب الإداري "${draft.fullName.trim()}" (${draft.username.trim()}) بنجاح.`,
        });
        setIsFormOpen(false);
        setEditingUserId(null);
      } else {
        setFormError(result.error ?? 'تعذر حفظ بيانات الحساب الإداري.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (user: AdminUser) => {
    if (
      currentSession.kind === 'sub_admin' &&
      currentSession.adminUserId === user.id
    ) {
      onNotice({
        type: 'error',
        text: 'لا يمكنك إيقاف حسابك الشخصي أثناء تسجيل الدخول به.',
      });
      return;
    }
    setBusyUserId(user.id);
    try {
      const res = await onToggleAdminUserStatus(user.id);
      if (res.ok) {
        onNotice({
          type: 'success',
          text: user.isActive
            ? `تم إيقاف حساب "${user.fullName}" ولن يتمكن من تسجيل الدخول لحين تفعيله.`
            : `تم تفعيل حساب "${user.fullName}" بنجاح.`,
        });
      } else {
        onNotice({
          type: 'error',
          text: res.error ?? 'تعذر تغيير حالة الحساب.',
        });
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDelete = async (user: AdminUser) => {
    if (
      currentSession.kind === 'sub_admin' &&
      currentSession.adminUserId === user.id
    ) {
      onNotice({
        type: 'error',
        text: 'لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول به.',
      });
      setConfirmDeleteId(null);
      return;
    }
    setBusyUserId(user.id);
    try {
      const res = await onDeleteAdminUser(user.id);
      if (res.ok) {
        onNotice({
          type: 'success',
          text: `تم حذف الحساب الإداري الإضافي "${user.fullName}" (${user.username}).`,
        });
      } else {
        onNotice({
          type: 'error',
          text: res.error ?? 'تعذر حذف الحساب الإداري.',
        });
      }
    } finally {
      setBusyUserId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Main Admin Locked Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-2 text-teal-800 shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                إدارة حسابات وصلاحيات الإدارة (تعدد المشرفين)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                إنشاء وتخصيص حسابات إدارية لأعضاء اللجنة والمشرفين مع تحديد الصلاحيات الدقيقة
                لكل حساب وإمكانية إيقافها أو تعديلها في أي وقت.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            <span>إضافة حساب مشرف جديد</span>
          </button>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">الحساب الرئيسي</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              المدير الرئيسي (صلاحيات كاملة)
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">إجمالي المشرفين المضافين</p>
            <p className="font-mono-tabular mt-1 text-base font-bold text-slate-900">
              {adminUsers.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">الحسابات النشطة حالياً</p>
            <p className="font-mono-tabular mt-1 text-base font-bold text-emerald-700">
              {activeCount} / {adminUsers.length}
            </p>
          </div>
        </div>

        {/* Locked Main Admin Card */}
        <div className="flex flex-col gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-teal-800 mt-0.5" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">المدير الرئيسي</span>
                <span className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                  نشط دائماً
                </span>
                <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  كامل الصلاحيات ({ADMIN_PERMISSION_META.length} / {ADMIN_PERMISSION_META.length})
                </span>
              </div>
              <p className="text-xs text-slate-600">
                يستخدم كلمة المرور الإدارية الرئيسية المحفوظة في Firestore ولا يمكن إيقافه أو حذفه
                حفاظاً على استمرارية التحكم بالنظام.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 shrink-0">
            <Lock className="h-3.5 w-3.5" />
            <span>حساب محمي</span>
          </div>
        </div>
      </section>

      {/* Add / Edit Sub-Admin Form Card */}
      {isFormOpen && (
        <section
          aria-label={editingUserId ? 'تعديل حساب مشرف' : 'إضافة حساب مشرف جديد'}
          className="rounded-xl border-2 border-slate-900 bg-white p-5 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-700" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingUserId
                  ? 'تعديل بيانات وصلاحيات الحساب الإداري'
                  : 'إنشاء حساب إداري جديد'}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeForm}
              disabled={isSaving}
              aria-label="إغلاق نموذج الحساب الإداري"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Identity Fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="subadmin-form-fullname"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  الاسم الكامل
                </label>
                <input
                  id="subadmin-form-fullname"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, fullName: e.target.value }));
                    if (formError) setFormError(null);
                  }}
                  placeholder="مثال: د. أحمد محمود علي"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="subadmin-form-roletitle"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  المسمى الوظيفي
                </label>
                <input
                  id="subadmin-form-roletitle"
                  type="text"
                  value={draft.roleTitle}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, roleTitle: e.target.value }));
                    if (formError) setFormError(null);
                  }}
                  placeholder="مثال: عضو لجنة التوزيع"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="subadmin-form-username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  اسم المستخدم (إنجليزي)
                </label>
                <input
                  id="subadmin-form-username"
                  type="text"
                  dir="ltr"
                  value={draft.username}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, username: e.target.value }));
                    if (formError) setFormError(null);
                  }}
                  placeholder="committee_01"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono-tabular text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="subadmin-form-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور الخاصة بالمشرف
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      id="subadmin-form-password"
                      type={showDraftPassword ? 'text' : 'password'}
                      dir="ltr"
                      value={draft.password}
                      onChange={(e) => {
                        setDraft((p) => ({ ...p, password: e.target.value }));
                        if (formError) setFormError(null);
                      }}
                      placeholder="ADM-XXXXXX"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-8 pl-2.5 font-mono-tabular text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowDraftPassword((s) => !s)}
                      aria-label={showDraftPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                    >
                      {showDraftPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, password: generateAdminUserPassword() }))
                    }
                    title="توليد كلمة مرور عشوائية"
                    aria-label="توليد كلمة مرور عشوائية"
                    className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-xs font-bold text-slate-900">حالة تفعيل الحساب</p>
                <p className="text-[11px] text-slate-500">
                  الحساب الموقوف لا يمكنه تسجيل الدخول إلى لوحة الإدارة.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>{draft.isActive ? 'حساب نشط (يسمح بالدخول)' : 'حساب موقوف'}</span>
              </label>
            </div>

            {/* Quick Presets */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  قوالب الصلاحيات السريعة (اختياري):
                </p>
                <span className="font-mono-tabular text-[11px] text-slate-500">
                  الصلاحيات المحددة: {draft.permissions.length} / {ADMIN_PERMISSION_META.length}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {ADMIN_ROLE_PRESETS.map((preset) => {
                  const isMatched = arePermissionSetsEqual(
                    draft.permissions,
                    preset.permissions
                  );
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.permissions)}
                      className={`rounded-lg border p-3 text-right transition-colors ${
                        isMatched
                          ? 'border-teal-700 bg-teal-50 text-teal-950'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{preset.label}</span>
                        {isMatched && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 8 Permissions Checkbox Matrix */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-900">
                مصفوفة الصلاحيات التفصيلية:
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ADMIN_PERMISSION_META.map((perm) => {
                  const checked = draft.permissions.includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                        checked
                          ? perm.sensitive
                            ? 'border-amber-400 bg-amber-50/70'
                            : 'border-teal-600 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900">
                            {perm.label}
                          </span>
                          {perm.sensitive && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              <ShieldAlert className="h-3 w-3" />
                              صلاحية حساسة
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {perm.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={isSaving}
                onClick={closeForm}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {isSaving
                    ? 'جارٍ الحفظ في Firestore...'
                    : editingUserId
                      ? 'حفظ التعديلات'
                      : 'إنشاء الحساب وحفظه'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Existing Sub-Admin Accounts List */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              قائمة الحسابات الإدارية الإضافية ({adminUsers.length})
            </h3>
            <p className="text-xs text-slate-500">
              يمكنك إظهار كلمة مرور المشرف لنسخها وتسليمها له، أو تعديل صلاحياته وإيقاف
              حسابه في أي وقت.
            </p>
          </div>
        </div>

        {adminUsers.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-600">
              لا توجد حسابات إدارية إضافية مضافة حتى الآن.
            </p>
            <p className="text-xs text-slate-500">
              انقر على «إضافة حساب مشرف جديد» لإنشاء حساب لعضو لجنة أو مشرف بصلاحيات
              محددة.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {adminUsers.map((user) => {
              const isRevealed = Boolean(revealedPasswords[user.id]);
              const isSelf =
                currentSession.kind === 'sub_admin' &&
                currentSession.adminUserId === user.id;
              const isBusy = busyUserId === user.id;

              return (
                <div
                  key={user.id}
                  data-testid={`admin-user-row-${user.username}`}
                  className={`p-4 sm:p-5 space-y-3 ${
                    user.isActive ? 'bg-white' : 'bg-slate-50/80'
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {user.fullName}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {user.roleTitle}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            user.isActive
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                              : 'border-red-300 bg-red-50 text-red-800'
                          }`}
                        >
                          {user.isActive ? 'نشط' : 'موقوف'}
                        </span>
                        {isSelf && (
                          <span className="rounded border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-900">
                            جلستك الحالية
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                        <div className="inline-flex items-center gap-1.5">
                          <span>اسم المستخدم:</span>
                          <span
                            dir="ltr"
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono-tabular font-semibold text-slate-900"
                          >
                            {user.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(`u_${user.id}`, user.username)}
                            aria-label={`نسخ اسم المستخدم ${user.username}`}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {copiedKey === `u_${user.id}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1.5">
                          <span>كلمة المرور:</span>
                          <span
                            dir="ltr"
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono-tabular font-semibold text-slate-900"
                          >
                            {isRevealed ? user.password : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPasswords((prev) => ({
                                ...prev,
                                [user.id]: !prev[user.id],
                              }))
                            }
                            aria-label={
                              isRevealed
                                ? `إخفاء كلمة مرور ${user.fullName}`
                                : `إظهار كلمة مرور ${user.fullName}`
                            }
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(`p_${user.id}`, user.password)}
                            aria-label={`نسخ كلمة مرور ${user.fullName}`}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {copiedKey === `p_${user.id}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditForm(user)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>تعديل الصلاحيات</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || isSelf}
                        onClick={() => handleToggleStatus(user)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-45 ${
                          user.isActive
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        {user.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            <span>إيقاف</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>تفعيل</span>
                          </>
                        )}
                      </button>

                      {confirmDeleteId !== user.id ? (
                        <button
                          type="button"
                          disabled={isBusy || isSelf}
                          onClick={() => setConfirmDeleteId(user.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-45"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1">
                          <span className="text-[11px] font-bold text-red-900">
                            تأكيد الحذف؟
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(user)}
                            className="rounded bg-red-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
                          >
                            نعم
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                          >
                            إلغاء
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Permission Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {user.permissions.map((permId) => {
                      const meta = ADMIN_PERMISSION_MAP[permId];
                      if (!meta) return null;
                      return (
                        <span
                          key={permId}
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                            meta.sensitive
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {meta.label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
