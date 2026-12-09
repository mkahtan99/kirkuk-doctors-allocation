import { AdminSession } from '../types/allocation';
import { hasAdminPermission, isMainAdminSession } from './adminRbac';

export type AdminDashboardTabId =
  | 'overview'
  | 'doctors'
  | 'seats'
  | 'settings'
  | 'audit';

export interface AdminTabDefinition {
  id: AdminDashboardTabId;
  label: string;
  shortLabel: string;
  tone?: 'default' | 'teal' | 'danger';
}

export const ADMIN_DASHBOARD_TABS: readonly AdminTabDefinition[] = [
  {
    id: 'overview',
    label: 'نظرة عامة والنتائج',
    shortLabel: 'نظرة عامة والنتائج',
    tone: 'default',
  },
  {
    id: 'doctors',
    label: 'الأطباء وكلمات المرور',
    shortLabel: 'الأطباء وكلمات المرور',
    tone: 'default',
  },
  {
    id: 'seats',
    label: 'المقاعد والوضع التجريبي',
    shortLabel: 'المقاعد والوضع التجريبي',
    tone: 'default',
  },
  {
    id: 'settings',
    label: 'الإعدادات والصلاحيات',
    shortLabel: 'الإعدادات والصلاحيات',
    tone: 'teal',
  },
  {
    id: 'audit',
    label: 'الرقابة والمسح',
    shortLabel: 'الرقابة والمسح',
    tone: 'danger',
  },
] as const;

export interface AdminSectionAccess {
  isMainAdmin: boolean;
  canViewOverview: boolean;
  canApproveResults: boolean;
  canToggleTags: boolean;
  canManageDoctors: boolean;
  canViewDoctorPreferences: boolean;
  canManageSeats: boolean;
  canResolveTies: boolean;
  canEditMinPreferences: boolean;
  canChangeMainPassword: boolean;
  canManageAdmins: boolean;
  canViewAuditLogs: boolean;
  canResetSystem: boolean;
}

export function getAdminSectionAccess(
  session: AdminSession | null
): AdminSectionAccess {
  const isMainAdmin = isMainAdminSession(session);
  const canViewOnly = hasAdminPermission(session, 'view_only');
  const canApproveResults = hasAdminPermission(session, 'approve_results');
  const canManageSeats = hasAdminPermission(session, 'manage_seats');
  const canManageDoctors = hasAdminPermission(session, 'manage_doctors');
  const canResolveTies = hasAdminPermission(session, 'resolve_ties');
  const canViewAuditLogs = hasAdminPermission(session, 'view_audit_logs');
  const canEditMinPreferences = hasAdminPermission(
    session,
    'edit_min_preferences'
  );
  const canViewDoctorPreferences = hasAdminPermission(
    session,
    'view_doctor_preferences'
  );
  const canResetSystem = hasAdminPermission(session, 'reset_system');
  const canManageAdmins = hasAdminPermission(session, 'manage_admins');

  return {
    isMainAdmin,
    canViewOverview: isMainAdmin || canViewOnly || canApproveResults,
    canApproveResults,
    canToggleTags: canApproveResults || canManageSeats,
    canManageDoctors,
    canViewDoctorPreferences,
    canManageSeats,
    canResolveTies,
    canEditMinPreferences,
    canChangeMainPassword: isMainAdmin,
    canManageAdmins,
    canViewAuditLogs,
    canResetSystem,
  };
}

export function canAccessAdminTab(
  session: AdminSession | null,
  tabId: AdminDashboardTabId
): boolean {
  if (!session) return false;
  const access = getAdminSectionAccess(session);

  switch (tabId) {
    case 'overview':
      return access.canViewOverview;
    case 'doctors':
      return access.canManageDoctors || access.canViewDoctorPreferences;
    case 'seats':
      return access.canManageSeats || access.canResolveTies;
    case 'settings':
      return (
        access.canEditMinPreferences ||
        access.canChangeMainPassword ||
        access.canManageAdmins
      );
    case 'audit':
      return access.canViewAuditLogs || access.canResetSystem;
    default:
      return false;
  }
}

/**
 * Returns the ordered list of Admin Dashboard tabs accessible to the given session.
 * Respects RBAC strictly so tabs without any granted permission are hidden.
 */
export function getAccessibleAdminTabs(
  session: AdminSession | null
): AdminTabDefinition[] {
  if (!session) return [];
  const allowed = ADMIN_DASHBOARD_TABS.filter((tab) =>
    canAccessAdminTab(session, tab.id)
  );
  if (allowed.length > 0) return allowed;
  // Defensive fallback: any authenticated admin session always gets at least overview
  return [ADMIN_DASHBOARD_TABS[0]];
}

/**
 * Resolves the active tab for an admin session:
 * - Preserves `currentTab` if it is still accessible.
 * - Otherwise automatically opens the first accessible tab within the session's permissions.
 */
export function resolveActiveAdminTab(
  session: AdminSession | null,
  currentTab: AdminDashboardTabId
): AdminDashboardTabId {
  const accessible = getAccessibleAdminTabs(session);
  if (accessible.length === 0) return 'overview';
  if (accessible.some((tab) => tab.id === currentTab)) {
    return currentTab;
  }
  return accessible[0].id;
}
