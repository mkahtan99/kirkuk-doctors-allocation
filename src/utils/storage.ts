import { createInitialSystemState } from '../data/seedData';
import { SystemState } from '../types/allocation';
import { mergeMissingSeedDoctors } from './doctorSync';

const STORAGE_KEY = 'kirkuk_medical_allocation_state_v3';
const LEGACY_V2_KEY = 'kirkuk_medical_allocation_state_v2';

/**
 * Storage Adapter designed for seamless future upgrade from LocalStorage
 * to Cloud Sync (Firebase Firestore / Cloud SQL / REST API).
 */
export interface PersistenceAdapter {
  loadState(): SystemState;
  saveState(state: SystemState): void;
  clearState(): void;
}

export const localPersistenceAdapter: PersistenceAdapter = {
  loadState(): SystemState {
    if (typeof window === 'undefined') {
      return createInitialSystemState();
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = createInitialSystemState();
        const legacyRaw = window.localStorage.getItem(LEGACY_V2_KEY);
        if (legacyRaw) {
          try {
            const legacy = JSON.parse(legacyRaw) as SystemState;
            if (Array.isArray(legacy?.doctors)) {
              const prefBySeq = new Map<number, string[]>();
              for (const d of legacy.doctors) {
                if (Array.isArray(d.preferences) && d.preferences.length > 0) {
                  prefBySeq.set(d.seq, d.preferences);
                }
              }
              if (prefBySeq.size > 0) {
                initial.doctors = initial.doctors.map((doc) => ({
                  ...doc,
                  preferences: prefBySeq.get(doc.seq) ?? doc.preferences,
                }));
              }
              if (legacy.settings) {
                initial.settings = { ...initial.settings, ...legacy.settings };
              }
              if (legacy.tieResolutions) {
                initial.tieResolutions = { ...legacy.tieResolutions };
              }
            }
          } catch {
            // Ignore malformed legacy payload
          }
        }
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed = JSON.parse(raw) as SystemState;
      if (!Array.isArray(parsed.specialties) || !Array.isArray(parsed.doctors)) {
        return createInitialSystemState();
      }
      const seed = createInitialSystemState();
      const merged = mergeMissingSeedDoctors(parsed.doctors, seed.doctors);
      const normalizedAdminUsers = Array.isArray(parsed.adminUsers)
        ? parsed.adminUsers
        : [];
      if (merged.added.length > 0 || !Array.isArray(parsed.adminUsers)) {
        const updatedState: SystemState = {
          ...parsed,
          doctors: merged.doctors,
          adminUsers: normalizedAdminUsers,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedState));
        return updatedState;
      }
      return parsed;
    } catch {
      return createInitialSystemState();
    }
  },

  saveState(state: SystemState): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  },

  clearState(): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(STORAGE_KEY);
  },
};
