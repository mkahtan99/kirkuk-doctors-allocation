export const DOCTOR_DRAFT_KEY_PREFIX = 'draft_prefs_';
export const DOCTOR_SESSION_KEY = 'kirkuk_active_doctor_session_id';

export function getDoctorDraftStorageKey(doctorId: string): string {
  return `${DOCTOR_DRAFT_KEY_PREFIX}${doctorId}`;
}

export function arePreferencesEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function loadDoctorDraft(doctorId: string): string[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getDoctorDraftStorageKey(doctorId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0
    );
    return valid;
  } catch {
    return null;
  }
}

export function saveDoctorDraft(doctorId: string, preferences: readonly string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = preferences.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0
    );
    window.localStorage.setItem(
      getDoctorDraftStorageKey(doctorId),
      JSON.stringify(clean)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearDoctorDraft(doctorId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(getDoctorDraftStorageKey(doctorId));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadActiveDoctorSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    // Check sessionStorage first, then fallback to localStorage
    const fromSession = window.sessionStorage?.getItem(DOCTOR_SESSION_KEY);
    if (fromSession && fromSession.trim().length > 0) {
      return fromSession.trim();
    }
    const fromLocal = window.localStorage?.getItem(DOCTOR_SESSION_KEY);
    if (fromLocal && fromLocal.trim().length > 0) {
      return fromLocal.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveDoctorSession(doctorId: string): void {
  if (typeof window === 'undefined') return;
  const cleanId = doctorId.trim();
  if (!cleanId) return;
  try {
    window.sessionStorage?.setItem(DOCTOR_SESSION_KEY, cleanId);
    window.localStorage?.setItem(DOCTOR_SESSION_KEY, cleanId);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearActiveDoctorSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(DOCTOR_SESSION_KEY);
    window.localStorage?.removeItem(DOCTOR_SESSION_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export interface ReconcileDraftResult {
  preferences: string[];
  isRestoredFromDraft: boolean;
}

export function reconcileDoctorPreferencesOnLogin(
  savedPrefs: readonly string[],
  storedDraft: readonly string[] | null
): ReconcileDraftResult {
  if (storedDraft && Array.isArray(storedDraft) && storedDraft.length > 0) {
    if (!arePreferencesEqual(savedPrefs, storedDraft)) {
      return {
        preferences: [...storedDraft],
        isRestoredFromDraft: true,
      };
    }
  }

  return {
    preferences: [...savedPrefs],
    isRestoredFromDraft: false,
  };
}
