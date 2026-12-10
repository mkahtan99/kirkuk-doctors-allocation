import { AdminSession, AdminUser, Doctor } from '../types/allocation';
import { syncAdminSessionWithUsers } from './adminRbac';
import { DOCTOR_DEACTIVATED_SESSION_NOTICE, isDoctorActive } from './doctorStatus';
import {
  clearActiveDoctorSession,
  DOCTOR_SESSION_KEY,
} from './doctorDraft';

export const DOCTOR_ACTIVE_SESSION_TOKEN_KEY = 'kirkuk_doctor_active_session_token_v1';
export const SINGLE_SESSION_KICKOUT_NOTICE =
  'تم تسجيل الدخول إلى حسابك من جهاز آخر، تم إنهاء هذه الجلسة لحماية حسابك';

export const PERSISTENT_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const DOCTOR_REMEMBER_KEY = 'kirkuk_remember_doctor_session_v1';
export const ADMIN_REMEMBER_KEY = 'kirkuk_remember_admin_session_v1';
export const ADMIN_SESSION_KEY = 'kirkuk_active_admin_session_v1';

export const SESSION_EXPIRED_NOTICE =
  'انتهت صلاحية الجلسة المحفوظة (14 يوماً). يرجى تسجيل الدخول مجدداً.';
export const DOCTOR_PASSWORD_CHANGED_NOTICE =
  'تم تغيير كلمة مرور حسابك — تم تسجيل الخروج تلقائياً لأسباب أمنية. يرجى تسجيل الدخول بكلمة المرور الجديدة.';
export const ADMIN_PASSWORD_CHANGED_NOTICE =
  'تم تغيير كلمة مرور الإدارة — تم تسجيل الخروج تلقائياً لأسباب أمنية. يرجى تسجيل الدخول بكلمة المرور الجديدة.';
export const SUB_ADMIN_REVOKED_NOTICE =
  'تم إيقاف هذا الحساب الإداري أو تغيّرت بياناته — تم تسجيل الخروج تلقائياً.';

export interface StoredDoctorSession {
  doctorId: string;
  fingerprint: string;
  createdAt: number;
  expiresAt: number;
  activeSessionId?: string;
}

export interface StoredAdminSession {
  session: AdminSession;
  fingerprint: string;
  createdAt: number;
  expiresAt: number;
}

/**
 * Deterministic 64-bit dual-round hash so raw passwords are never stored in localStorage.
 */
export function computeSessionFingerprint(parts: readonly string[]): string {
  const payload = parts.join('\u0001');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const code = payload.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function computeDoctorSessionFingerprint(
  doctor: Pick<Doctor, 'id' | 'password' | 'isActive'>
): string {
  return computeSessionFingerprint([
    'doctor',
    doctor.id,
    doctor.password,
    doctor.isActive !== false ? 'active' : 'inactive',
  ]);
}

export function computeMainAdminSessionFingerprint(adminPassword: string): string {
  return computeSessionFingerprint(['main_admin', adminPassword]);
}

export function computeSubAdminSessionFingerprint(
  user: Pick<AdminUser, 'id' | 'username' | 'password' | 'isActive'>
): string {
  return computeSessionFingerprint([
    'sub_admin',
    user.id,
    user.username,
    user.password,
    user.isActive ? 'active' : 'inactive',
  ]);
}

function readLocalRememberedDoctor(): StoredDoctorSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(DOCTOR_REMEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDoctorSession>;
    if (
      !parsed ||
      typeof parsed.doctorId !== 'string' ||
      typeof parsed.fingerprint !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      doctorId: parsed.doctorId,
      fingerprint: parsed.fingerprint,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : 0,
      expiresAt: parsed.expiresAt,
      activeSessionId:
        typeof parsed.activeSessionId === 'string' ? parsed.activeSessionId : undefined,
    };
  } catch {
    return null;
  }
}

export function hasRememberedDoctorSession(): boolean {
  return readLocalRememberedDoctor() !== null;
}

export function getStoredDoctorActiveSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = window.sessionStorage?.getItem(DOCTOR_ACTIVE_SESSION_TOKEN_KEY);
    if (fromSession && fromSession.trim().length > 0) {
      return fromSession.trim();
    }
    const remembered = readLocalRememberedDoctor();
    if (remembered?.activeSessionId) {
      return remembered.activeSessionId;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePersistentDoctorSession(
  doctor: Pick<Doctor, 'id' | 'password' | 'isActive'>,
  rememberMe: boolean,
  nowMs: number = Date.now(),
  activeSessionId?: string
): void {
  if (typeof window === 'undefined') return;
  const cleanId = doctor.id.trim();
  if (!cleanId) return;
  try {
    window.sessionStorage?.setItem(DOCTOR_SESSION_KEY, cleanId);
    if (activeSessionId) {
      window.sessionStorage?.setItem(DOCTOR_ACTIVE_SESSION_TOKEN_KEY, activeSessionId);
    }
    if (rememberMe) {
      const payload: StoredDoctorSession = {
        doctorId: cleanId,
        fingerprint: computeDoctorSessionFingerprint(doctor),
        createdAt: nowMs,
        expiresAt: nowMs + PERSISTENT_SESSION_TTL_MS,
        activeSessionId: activeSessionId ?? getStoredDoctorActiveSessionId() ?? undefined,
      };
      window.localStorage?.setItem(DOCTOR_REMEMBER_KEY, JSON.stringify(payload));
      window.localStorage?.removeItem(DOCTOR_SESSION_KEY);
    } else {
      window.localStorage?.removeItem(DOCTOR_REMEMBER_KEY);
      window.localStorage?.removeItem(DOCTOR_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadInitialDoctorSession(
  nowMs: number = Date.now()
): { doctorId: string | null; expiredNotice: string | null } {
  if (typeof window === 'undefined') {
    return { doctorId: null, expiredNotice: null };
  }
  try {
    const remembered = readLocalRememberedDoctor();
    if (remembered) {
      if (nowMs > remembered.expiresAt) {
        clearPersistentDoctorSession();
        return { doctorId: null, expiredNotice: SESSION_EXPIRED_NOTICE };
      }
      window.sessionStorage?.setItem(DOCTOR_SESSION_KEY, remembered.doctorId);
      return { doctorId: remembered.doctorId, expiredNotice: null };
    }

    const fromSession = window.sessionStorage?.getItem(DOCTOR_SESSION_KEY);
    if (fromSession && fromSession.trim().length > 0) {
      return { doctorId: fromSession.trim(), expiredNotice: null };
    }
    return { doctorId: null, expiredNotice: null };
  } catch {
    return { doctorId: null, expiredNotice: null };
  }
}

export function clearPersistentDoctorSession(): void {
  clearActiveDoctorSession();
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(DOCTOR_ACTIVE_SESSION_TOKEN_KEY);
    window.localStorage?.removeItem(DOCTOR_REMEMBER_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function verifyPersistentDoctorSession(
  loggedInDoctorId: string | null,
  doctors: readonly Doctor[],
  nowMs: number = Date.now(),
  currentClientSessionId?: string | null
): { valid: boolean; notice?: string } {
  if (!loggedInDoctorId) return { valid: true };

  const remembered = readLocalRememberedDoctor();
  if (remembered && nowMs > remembered.expiresAt) {
    return { valid: false, notice: SESSION_EXPIRED_NOTICE };
  }

  if (doctors.length === 0) return { valid: true };
  const doctor = doctors.find((d) => d.id === loggedInDoctorId);
  if (!doctor) {
    return {
      valid: false,
      notice: 'لم يعد حساب الطبيب موجوداً في النظام — تم تسجيل الخروج تلقائياً.',
    };
  }
  if (!isDoctorActive(doctor)) {
    return { valid: false, notice: DOCTOR_DEACTIVATED_SESSION_NOTICE };
  }
  if (remembered && remembered.doctorId === doctor.id) {
    const expectedFp = computeDoctorSessionFingerprint(doctor);
    if (remembered.fingerprint !== expectedFp) {
      return { valid: false, notice: DOCTOR_PASSWORD_CHANGED_NOTICE };
    }
  }
  if (
    currentClientSessionId &&
    doctor.activeSessionId &&
    doctor.activeSessionId !== currentClientSessionId
  ) {
    return { valid: false, notice: SINGLE_SESSION_KICKOUT_NOTICE };
  }
  return { valid: true };
}

function readLocalRememberedAdmin(): StoredAdminSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_REMEMBER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAdminSession>;
    if (
      !parsed ||
      !parsed.session ||
      typeof parsed.fingerprint !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    return {
      session: parsed.session,
      fingerprint: parsed.fingerprint,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : 0,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function hasRememberedAdminSession(): boolean {
  return readLocalRememberedAdmin() !== null;
}

export function savePersistentAdminSession(
  session: AdminSession,
  fingerprint: string,
  rememberMe: boolean,
  nowMs: number = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    if (rememberMe) {
      const payload: StoredAdminSession = {
        session,
        fingerprint,
        createdAt: nowMs,
        expiresAt: nowMs + PERSISTENT_SESSION_TTL_MS,
      };
      window.localStorage?.setItem(ADMIN_REMEMBER_KEY, JSON.stringify(payload));
    } else {
      window.localStorage?.removeItem(ADMIN_REMEMBER_KEY);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadInitialAdminSession(
  nowMs: number = Date.now()
): { session: AdminSession | null; expiredNotice: string | null } {
  if (typeof window === 'undefined') {
    return { session: null, expiredNotice: null };
  }
  try {
    const remembered = readLocalRememberedAdmin();
    if (remembered) {
      if (nowMs > remembered.expiresAt) {
        clearPersistentAdminSession();
        return { session: null, expiredNotice: SESSION_EXPIRED_NOTICE };
      }
      window.sessionStorage?.setItem(
        ADMIN_SESSION_KEY,
        JSON.stringify(remembered.session)
      );
      return { session: remembered.session, expiredNotice: null };
    }

    const fromSession = window.sessionStorage?.getItem(ADMIN_SESSION_KEY);
    if (fromSession) {
      const parsed = JSON.parse(fromSession) as AdminSession;
      if (parsed && parsed.kind && parsed.adminUserId) {
        return { session: parsed, expiredNotice: null };
      }
    }
    return { session: null, expiredNotice: null };
  } catch {
    return { session: null, expiredNotice: null };
  }
}

export function clearPersistentAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(ADMIN_SESSION_KEY);
    window.localStorage?.removeItem(ADMIN_REMEMBER_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function verifyPersistentAdminSession(
  adminSession: AdminSession | null,
  adminPassword: string,
  adminUsers: readonly AdminUser[],
  nowMs: number = Date.now()
): { valid: boolean; nextSession: AdminSession | null; notice?: string } {
  if (!adminSession) return { valid: true, nextSession: null };

  const remembered = readLocalRememberedAdmin();
  if (remembered && nowMs > remembered.expiresAt) {
    return { valid: false, nextSession: null, notice: SESSION_EXPIRED_NOTICE };
  }

  if (adminSession.kind === 'main_admin') {
    if (remembered && remembered.session.kind === 'main_admin') {
      const expectedFp = computeMainAdminSessionFingerprint(adminPassword);
      if (remembered.fingerprint !== expectedFp) {
        return {
          valid: false,
          nextSession: null,
          notice: ADMIN_PASSWORD_CHANGED_NOTICE,
        };
      }
    }
    return { valid: true, nextSession: adminSession };
  }

  // Sub-admin verification
  const synced = syncAdminSessionWithUsers(adminSession, [...adminUsers]);
  if (!synced.session) {
    return {
      valid: false,
      nextSession: null,
      notice: synced.notice ?? SUB_ADMIN_REVOKED_NOTICE,
    };
  }

  const matchedUser = adminUsers.find((u) => u.id === adminSession.adminUserId);
  if (
    matchedUser &&
    remembered &&
    remembered.session.kind === 'sub_admin' &&
    remembered.session.adminUserId === matchedUser.id
  ) {
    const expectedFp = computeSubAdminSessionFingerprint(matchedUser);
    if (remembered.fingerprint !== expectedFp) {
      return {
        valid: false,
        nextSession: null,
        notice: ADMIN_PASSWORD_CHANGED_NOTICE,
      };
    }
  }

  return { valid: true, nextSession: synced.session, notice: synced.notice ?? undefined };
}
