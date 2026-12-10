import {
  AdminPermission,
  AdminSession,
  AdminUser,
} from '../types/allocation';

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'view_only',
  'manage_seats',
  'manage_doctors',
  'resolve_ties',
  'approve_results',
  'view_audit_logs',
  'edit_min_preferences',
  'view_doctor_preferences',
  'reset_system',
  'manage_admins',
];

export interface AdminPermissionMeta {
  id: AdminPermission;
  label: string;
  description: string;
  sensitive?: boolean;
}

export const ADMIN_PERMISSION_META: AdminPermissionMeta[] = [
  {
    id: 'view_only',
    label: 'مشاهدة النتائج والبيانات',
    description: 'مشاهدة النتائج والتقارير والبيانات فقط بدون أي تعديل.',
  },
  {
    id: 'manage_seats',
    label: 'إدارة المقاعد والاختصاصات',
    description: 'تعديل عدد مقاعد الاختصاصات وإضافة وتعديل بياناتها ووسومها.',
  },
  {
    id: 'manage_doctors',
    label: 'إدارة الأطباء وكلمات المرور',
    description: 'إدارة الأطباء وعرض وتوليد وتصدير كلمات المرور وإدارة الرغبات.',
  },
  {
    id: 'resolve_ties',
    label: 'حسم التعادل',
    description: 'حسم التعادل اليدوي بين الأطباء المتساويين في المعدل التراكمي.',
  },
  {
    id: 'approve_results',
    label: 'اعتماد النتائج وفتح/إغلاق التقديم',
    description: 'اعتماد النتائج النهائية وإغلاق أو فتح نافذة تعديل الرغبات.',
  },
  {
    id: 'view_audit_logs',
    label: 'الاطلاع على سجل العمليات',
    description: 'مراجعة سجل التدقيق والعمليات والرقابة لجميع الحركات.',
  },
  {
    id: 'edit_min_preferences',
    label: 'تعديل الحد الأدنى لعدد الاختيارات',
    description: 'تعديل الحد الأدنى لعدد الاختصاصات المطلوبة من الأطباء عند التقديم (1 إلى عدد الاختصاصات المتاحة).',
  },
  {
    id: 'view_doctor_preferences',
    label: 'مشاهدة تفاصيل اختيارات ورغبات الأطباء',
    description: 'النقر على اسم أي طبيب لمشاهدة قائمة رغباته المرتبة ونسخها في لوحة الإدارة والنتائج الحية.',
  },
  {
    id: 'reset_system',
    label: 'إعادة الضبط والمسح (منطقة خطرة)',
    description: 'الوصول إلى نافذة إعادة الضبط والمسح وتصفير الدورات.',
    sensitive: true,
  },
  {
    id: 'manage_admins',
    label: 'إدارة حسابات الإدارة',
    description: 'إضافة وتعديل وإيقاف حسابات المشرفين وصلاحيات الإدارة الأخرى.',
    sensitive: true,
  },
];

export const ADMIN_PERMISSION_MAP: Record<AdminPermission, AdminPermissionMeta> =
  ADMIN_PERMISSION_META.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<AdminPermission, AdminPermissionMeta>
  );

export interface AdminRolePreset {
  id: string;
  label: string;
  description: string;
  permissions: AdminPermission[];
}

export const ADMIN_ROLE_PRESETS: AdminRolePreset[] = [
  {
    id: 'read_only',
    label: 'مشاهدة فقط',
    description: 'للمتابعة والاطلاع وتصدير التقارير العامة دون أي تعديل.',
    permissions: ['view_only'],
  },
  {
    id: 'seats_and_doctors',
    label: 'مشرف مقاعد وأطباء',
    description: 'إدارة الاختصاصات والمقاعد والأطباء وكلمات المرور ومشاهدة رغبات الأطباء وسجل العمليات.',
    permissions: [
      'view_only',
      'manage_seats',
      'manage_doctors',
      'view_doctor_preferences',
      'view_audit_logs',
    ],
  },
  {
    id: 'full_except_danger_admins',
    label: 'صلاحيات كاملة باستثناء المسح وإدارة المدراء',
    description: 'جميع صلاحيات اللجنة والتوزيع والاعتماد دون المنطقة الخطرة وإدارة الحسابات.',
    permissions: [
      'view_only',
      'manage_seats',
      'manage_doctors',
      'resolve_ties',
      'approve_results',
      'view_audit_logs',
      'edit_min_preferences',
      'view_doctor_preferences',
    ],
  },
];

export function normalizeAdminPermissions(raw: unknown): AdminPermission[] {
  if (!Array.isArray(raw)) return ['view_only'];
  const validSet = new Set<AdminPermission>(ALL_ADMIN_PERMISSIONS);
  const filtered = raw.filter(
    (item): item is AdminPermission =>
      typeof item === 'string' && validSet.has(item as AdminPermission)
  );
  const deduped = Array.from(new Set(filtered));
  return deduped.length > 0 ? deduped : ['view_only'];
}

export function createMainAdminSession(): AdminSession {
  return {
    kind: 'main_admin',
    adminUserId: 'main_admin',
    username: 'admin',
    displayName: 'المدير الرئيسي',
    roleTitle: 'صلاحيات الإدارة الكاملة',
    permissions: [...ALL_ADMIN_PERMISSIONS],
  };
}

export function buildSubAdminSession(user: AdminUser): AdminSession {
  return {
    kind: 'sub_admin',
    adminUserId: user.id,
    username: user.username,
    displayName: user.fullName,
    roleTitle: user.roleTitle,
    permissions: normalizeAdminPermissions(user.permissions),
  };
}

export function isMainAdminSession(session: AdminSession | null): boolean {
  return session?.kind === 'main_admin';
}

export function hasAdminPermission(
  session: AdminSession | null,
  permission: AdminPermission
): boolean {
  if (!session) return false;
  if (session.kind === 'main_admin') return true;
  return session.permissions.includes(permission);
}

export function formatAdminActorName(session: AdminSession | null): string {
  if (!session || session.kind === 'main_admin') {
    return 'المدير الرئيسي';
  }
  return session.roleTitle
    ? `${session.displayName} (${session.roleTitle})`
    : session.displayName;
}

export function sanitizeAdminUsersFromFirestore(raw: unknown): AdminUser[] {
  if (!Array.isArray(raw)) return [];
  const result: AdminUser[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const fullName = typeof row.fullName === 'string' ? row.fullName.trim() : '';
    const roleTitle = typeof row.roleTitle === 'string' ? row.roleTitle.trim() : '';
    const username = typeof row.username === 'string' ? row.username.trim() : '';
    const password = typeof row.password === 'string' ? row.password.trim() : '';
    if (!id || !fullName || !username || !password || seenIds.has(id)) continue;
    seenIds.add(id);
    result.push({
      id,
      fullName,
      roleTitle: roleTitle || 'مشرف إداري',
      username,
      password,
      isActive: row.isActive !== false,
      permissions: normalizeAdminPermissions(row.permissions),
      createdAt:
        typeof row.createdAt === 'string' ? row.createdAt : new Date().toISOString(),
      updatedAt:
        typeof row.updatedAt === 'string' ? row.updatedAt : new Date().toISOString(),
    });
  }
  return result;
}

export function generateAdminUserPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `ADM-${code}`;
}

export interface AdminUserDraftInput {
  fullName: string;
  roleTitle: string;
  username: string;
  password: string;
  isActive: boolean;
  permissions: AdminPermission[];
}

export function validateAdminUserDraft(
  draft: AdminUserDraftInput,
  existingUsers: AdminUser[],
  editingUserId?: string
): { valid: true; normalized: AdminUserDraftInput } | { valid: false; error: string } {
  const fullName = draft.fullName.trim();
  const roleTitle = draft.roleTitle.trim();
  const username = draft.username.trim();
  const password = draft.password.trim();

  if (fullName.length < 2) {
    return { valid: false, error: 'يرجى إدخال الاسم الكامل للمشرف.' };
  }
  if (roleTitle.length < 2) {
    return { valid: false, error: 'يرجى إدخال المسمى الوظيفي (مثلاً: عضو لجنة).' };
  }
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
    return {
      valid: false,
      error:
        'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً/رقماً باللغة الإنجليزية (يسمح بـ . و _ و -).',
    };
  }
  const lowerUsername = username.toLowerCase();
  if (lowerUsername === 'admin' || lowerUsername === 'main_admin') {
    return {
      valid: false,
      error: 'هذا المعرّف محجوز للمدير الرئيسي، يرجى اختيار اسم مستخدم آخر.',
    };
  }
  const duplicate = existingUsers.find(
    (u) => u.id !== editingUserId && u.username.toLowerCase() === lowerUsername
  );
  if (duplicate) {
    return {
      valid: false,
      error: `اسم المستخدم "${username}" مستخدم بالفعل لحساب آخر.`,
    };
  }
  if (password.length < 6) {
    return {
      valid: false,
      error: 'يجب أن لا تقل كلمة مرور الحساب الإداري عن 6 أحرف أو أرقام.',
    };
  }
  if (!Array.isArray(draft.permissions) || draft.permissions.length === 0) {
    return {
      valid: false,
      error: 'يرجى اختيار صلاحية واحدة على الأقل لهذا الحساب.',
    };
  }

  return {
    valid: true,
    normalized: {
      fullName,
      roleTitle,
      username,
      password,
      isActive: Boolean(draft.isActive),
      permissions: normalizeAdminPermissions(draft.permissions),
    },
  };
}

export function authenticateSubAdminCredentials(
  adminUsers: AdminUser[],
  rawUsername: string,
  rawPassword: string
):
  | { ok: true; user: AdminUser; session: AdminSession }
  | { ok: false; error: string } {
  const uname = rawUsername.trim().toLowerCase();
  const pwd = rawPassword.trim();
  if (!uname || !pwd) {
    return {
      ok: false,
      error: 'يرجى إدخال اسم المستخدم وكلمة المرور الخاصة بالمشرف.',
    };
  }

  const user = adminUsers.find((u) => u.username.toLowerCase() === uname);
  if (!user || user.password !== pwd) {
    return {
      ok: false,
      error: 'اسم المستخدم أو كلمة المرور الخاصة بالمشرف غير صحيحة.',
    };
  }

  if (!user.isActive) {
    return {
      ok: false,
      error: 'هذا الحساب موقوف حالياً من قِبل المدير الرئيسي. يرجى مراجعة الإدارة.',
    };
  }

  return {
    ok: true,
    user,
    session: buildSubAdminSession(user),
  };
}

export function syncAdminSessionWithUsers(
  currentSession: AdminSession | null,
  adminUsers: AdminUser[]
): { session: AdminSession | null; notice: string | null } {
  if (!currentSession || currentSession.kind === 'main_admin') {
    return { session: currentSession, notice: null };
  }

  const latest = adminUsers.find((u) => u.id === currentSession.adminUserId);
  if (!latest) {
    return {
      session: null,
      notice: 'تم حذف حسابك الإداري من قِبل المدير الرئيسي وتم تسجيل خروجك.',
    };
  }
  if (!latest.isActive) {
    return {
      session: null,
      notice: 'تم إيقاف حسابك الإداري من قِبل المدير الرئيسي.',
    };
  }

  return {
    session: buildSubAdminSession(latest),
    notice: null,
  };
}
