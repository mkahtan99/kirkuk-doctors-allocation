import {
  collection,
  doc,
  DocumentReference,
  getDocFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '../firebase';
import { createInitialSystemState } from '../data/seedData';
import {
  AdminSession,
  AdminUser,
  AuditLogEntry,
  DeviceProfileDoctorRef,
  DeviceProfileRecord,
  Doctor,
  DoctorDeviceInfo,
  IntruderAlertMetadata,
  KnownDeviceRecord,
  Specialty,
  SystemSettings,
  SystemState,
} from '../types/allocation';
import {
  DEFAULT_ADMIN_PASSWORD,
  resolveAdminPasswordFromDoc,
} from '../utils/adminAuth';
import {
  authenticateSubAdminCredentials,
  sanitizeAdminUsersFromFirestore,
} from '../utils/adminRbac';
import {
  DangerResetMode,
  resetAllocationSettingsPreservingPassword,
} from '../utils/dangerZone';
import { findMissingSeedDoctors } from '../utils/doctorSync';
import { sortDoctorsByGpaDesc } from '../utils/doctorRanking';
import {
  buildTrialSeatsBackup,
  restoreSpecialtiesFromBackup,
  sanitizeTrialSeatsBackup,
} from '../utils/trialSeatsMode';
import { resolveMinPreferences } from '../utils/allocationViews';
import {
  buildAutoCloseAuditLogId,
  buildAutoCloseAuditSummary,
  sanitizeSubmissionDeadline,
} from '../utils/submissionDeadline';

const COL_DOCTORS = 'doctors';
const COL_SPECIALTIES = 'specialties';
const COL_SYSTEM = 'system';
const DOC_SYSTEM_CONFIG = 'config';
const COL_AUDIT_LOGS = 'auditLogs';
const COL_DEVICE_PROFILES = 'deviceProfiles';

type BatchOp =
  | { type: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'update'; ref: DocumentReference; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference };

async function commitBatchInChunks(ops: BatchOp[], chunkSize = 400): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

function serializeDoctor(docData: Doctor): Record<string, unknown> {
  return {
    id: docData.id,
    seq: docData.seq,
    fullName: docData.fullName,
    gpa: docData.gpa,
    gender: docData.gender,
    residence: docData.residence,
    workplace: docData.workplace,
    notes: docData.notes,
    username: docData.username,
    password: docData.password,
    preferences: [...docData.preferences],
    isActive: docData.isActive !== false,
    deactivatedAt: docData.deactivatedAt ?? null,
    deactivatedReason: docData.deactivatedReason ?? '',
    activeSessionId: docData.activeSessionId ?? null,
    lastDeviceInfo: docData.lastDeviceInfo ?? null,
    knownDevices: Array.isArray(docData.knownDevices) ? docData.knownDevices : [],
  };
}

function serializeSpecialty(spec: Specialty): Record<string, unknown> {
  return {
    id: spec.id,
    order: spec.order,
    name: spec.name,
    seats: spec.seats,
    tags: [...spec.tags],
  };
}

function serializeAdminUser(user: AdminUser): Record<string, unknown> {
  return {
    id: user.id,
    fullName: user.fullName,
    roleTitle: user.roleTitle,
    username: user.username,
    password: user.password,
    isActive: user.isActive,
    permissions: [...user.permissions],
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function serializeSystemConfig(
  settings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[] = []
): Record<string, unknown> {
  const effectiveAdminPassword =
    settings.adminPassword && settings.adminPassword.trim().length > 0
      ? settings.adminPassword.trim()
      : DEFAULT_ADMIN_PASSWORD;
  const isTrialMode = Boolean(settings.isTrialMode);
  const trialSeatsBackup = isTrialMode
    ? sanitizeTrialSeatsBackup(settings.trialSeatsBackup)
    : null;
  const trialStartedAt = isTrialMode ? (settings.trialStartedAt ?? null) : null;
  const trialStartedBy = isTrialMode ? (settings.trialStartedBy ?? null) : null;
  const minPreferences = resolveMinPreferences(settings.minPreferences);
  const submissionDeadline = sanitizeSubmissionDeadline(settings.submissionDeadline);

  const normalizedSettings: SystemSettings = {
    ...settings,
    adminPassword: effectiveAdminPassword,
    minPreferences,
    isTrialMode,
    trialSeatsBackup,
    trialStartedAt,
    trialStartedBy,
    submissionDeadline,
  };

  return {
    adminPassword: effectiveAdminPassword,
    minPreferences,
    isTrialMode,
    trialSeatsBackup,
    trialStartedAt,
    trialStartedBy,
    submissionDeadline,
    settings: normalizedSettings,
    tieResolutions: { ...tieResolutions },
    adminUsers: adminUsers.map(serializeAdminUser),
    updatedAt: new Date().toISOString(),
  };
}

function serializeAuditLog(log: AuditLogEntry): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: log.id,
    timestamp: log.timestamp,
    actorRole: log.actorRole,
    actorName: log.actorName,
    actionType: log.actionType,
    summary: log.summary,
  };
  if (log.metadata) {
    base.metadata = log.metadata;
  }
  return base;
}

export interface SeedCloudResult {
  alreadyPopulated: boolean;
  seededDoctors: number;
  seededSpecialties: number;
  totalDoctorsInCloud: number;
  totalSpecialtiesInCloud: number;
}

/**
 * Smart Seed / Upsert Missing:
 * Uses deterministic document IDs (`doc_001`..`doc_143`, `spec_01`..`spec_32`, `system/config`)
 * so re-running never creates duplicates and never overwrites already-saved doctor preferences.
 */
export async function seedInitialDataToFirestore(options?: {
  onlyIfCompletelyEmpty?: boolean;
  actorName?: string;
}): Promise<SeedCloudResult> {
  const onlyIfCompletelyEmpty = options?.onlyIfCompletelyEmpty ?? false;
  const actorName = options?.actorName ?? 'المشرف العام';
  const seed = createInitialSystemState();

  try {
    const [existingDocsSnap, existingSpecsSnap, existingConfigSnap] = await Promise.all([
      getDocsFromServer(collection(db, COL_DOCTORS)),
      getDocsFromServer(collection(db, COL_SPECIALTIES)),
      getDocFromServer(doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG)),
    ]);

    const existingDocIds = new Set(existingDocsSnap.docs.map((d) => d.id));
    const existingSpecIds = new Set(existingSpecsSnap.docs.map((s) => s.id));

    if (onlyIfCompletelyEmpty && (existingDocIds.size > 0 || existingSpecIds.size > 0)) {
      return {
        alreadyPopulated: true,
        seededDoctors: 0,
        seededSpecialties: 0,
        totalDoctorsInCloud: existingDocIds.size,
        totalSpecialtiesInCloud: existingSpecIds.size,
      };
    }

    const ops: BatchOp[] = [];
    let seededDoctors = 0;
    let seededSpecialties = 0;

    for (const d of seed.doctors) {
      if (!existingDocIds.has(d.id)) {
        ops.push({
          type: 'set',
          ref: doc(db, COL_DOCTORS, d.id),
          data: serializeDoctor(d),
        });
        seededDoctors++;
      }
    }

    for (const s of seed.specialties) {
      if (!existingSpecIds.has(s.id)) {
        ops.push({
          type: 'set',
          ref: doc(db, COL_SPECIALTIES, s.id),
          data: serializeSpecialty(s),
        });
        seededSpecialties++;
      }
    }

    if (!existingConfigSnap.exists()) {
      ops.push({
        type: 'set',
        ref: doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
        data: serializeSystemConfig(
          seed.settings,
          seed.tieResolutions,
          seed.adminUsers
        ),
      });
    }

    if (ops.length > 0) {
      const seedLog: AuditLogEntry = {
        id: `log_seed_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole: onlyIfCompletelyEmpty ? 'system' : 'admin',
        actorName,
        actionType: 'SYSTEM_RESET',
        summary: `تهيئة قاعدة البيانات السحابية (Firestore): رفع ${seededDoctors} طبيباً و${seededSpecialties} اختصاصاً دون تكرار.`,
      };
      ops.push({
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, seedLog.id),
        data: serializeAuditLog(seedLog),
      });
      await commitBatchInChunks(ops);
    }

    return {
      alreadyPopulated: seededDoctors === 0 && seededSpecialties === 0,
      seededDoctors,
      seededSpecialties,
      totalDoctorsInCloud: existingDocIds.size + seededDoctors,
      totalSpecialtiesInCloud: existingSpecIds.size + seededSpecialties,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'seedInitialDataToFirestore');
    throw error;
  }
}

export interface SyncMissingDoctorsResult {
  addedCount: number;
  addedDoctorNames: string[];
  totalDoctorsInCloud: number;
}

let syncMissingInFlight: Promise<SyncMissingDoctorsResult> | null = null;

/**
 * Checks live Firestore `doctors` collection against seed doctors by normalized name
 * and inserts ONLY genuinely missing doctors without modifying or deleting any existing records.
 */
export async function syncMissingSeedDoctorsToFirestore(options?: {
  actorName?: string;
  actorRole?: AuditLogEntry['actorRole'];
}): Promise<SyncMissingDoctorsResult> {
  if (syncMissingInFlight) {
    return syncMissingInFlight;
  }

  const actorName = options?.actorName ?? 'النظام الإلكتروني';
  const actorRole = options?.actorRole ?? 'system';

  syncMissingInFlight = (async (): Promise<SyncMissingDoctorsResult> => {
    try {
      const existingDocsSnap = await getDocsFromServer(collection(db, COL_DOCTORS));
      if (existingDocsSnap.empty) {
        return {
          addedCount: 0,
          addedDoctorNames: [],
          totalDoctorsInCloud: 0,
        };
      }

      const existingDoctors = existingDocsSnap.docs.map((d) => d.data() as Doctor);
      const seed = createInitialSystemState();
      const missingDoctors = findMissingSeedDoctors(existingDoctors, seed.doctors);

      if (missingDoctors.length === 0) {
        return {
          addedCount: 0,
          addedDoctorNames: [],
          totalDoctorsInCloud: existingDoctors.length,
        };
      }

      const ops: BatchOp[] = missingDoctors.map((docItem) => ({
        type: 'set',
        ref: doc(db, COL_DOCTORS, docItem.id),
        data: serializeDoctor(docItem),
      }));

      const namesSummary = missingDoctors.map((d) => d.fullName).join('، ');
      const syncLog: AuditLogEntry = {
        id: `log_sync_doctors_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorRole,
        actorName,
        actionType: 'DOCTOR_SAVED',
        summary: `مزامنة تلقائية للأطباء الجدد: تمت إضافة (${missingDoctors.length}) طبيباً إلى Firestore (${namesSummary}) دون المساس ببيانات الأطباء الحاليين.`,
      };
      ops.push({
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, syncLog.id),
        data: serializeAuditLog(syncLog),
      });

      await commitBatchInChunks(ops);

      return {
        addedCount: missingDoctors.length,
        addedDoctorNames: missingDoctors.map((d) => d.fullName),
        totalDoctorsInCloud: existingDoctors.length + missingDoctors.length,
      };
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, 'syncMissingSeedDoctorsToFirestore');
      throw error;
    } finally {
      syncMissingInFlight = null;
    }
  })();

  return syncMissingInFlight;
}

export interface FirestoreSyncCallbacks {
  onDoctorsSnapshot: (doctors: Doctor[]) => void;
  onSpecialtiesSnapshot: (specialties: Specialty[]) => void;
  onSystemConfigSnapshot: (
    settings: SystemSettings,
    tieResolutions: Record<string, string[]>,
    adminUsers: AdminUser[]
  ) => void;
  onAuditLogsSnapshot: (logs: AuditLogEntry[]) => void;
  onConnectionStatus: (connected: boolean, errorMessage?: string) => void;
}

export function subscribeToFirestoreState(
  callbacks: FirestoreSyncCallbacks
): Unsubscribe {
  const unsubDoctors = onSnapshot(
    collection(db, COL_DOCTORS),
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        callbacks.onConnectionStatus(true);
      }
      if (snapshot.empty) return;
      const doctors = sortDoctorsByGpaDesc(
        snapshot.docs.map((d) => {
          const raw = d.data() as Doctor;
          return {
            ...raw,
            isActive: raw.isActive !== false,
            deactivatedAt: raw.deactivatedAt ?? null,
            deactivatedReason: raw.deactivatedReason ?? '',
            activeSessionId: raw.activeSessionId ?? null,
            lastDeviceInfo: raw.lastDeviceInfo ?? null,
            knownDevices: Array.isArray(raw.knownDevices) ? raw.knownDevices : [],
          };
        })
      );
      callbacks.onDoctorsSnapshot(doctors);
    },
    (error) => {
      const info = logFirestoreError(error, OperationType.GET, COL_DOCTORS);
      callbacks.onConnectionStatus(false, info.error);
    }
  );

  const unsubSpecs = onSnapshot(
    collection(db, COL_SPECIALTIES),
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        callbacks.onConnectionStatus(true);
      }
      if (snapshot.empty) return;
      const specialties = snapshot.docs
        .map((d) => d.data() as Specialty)
        .sort((a, b) => a.order - b.order);
      callbacks.onSpecialtiesSnapshot(specialties);
    },
    (error) => {
      const info = logFirestoreError(error, OperationType.GET, COL_SPECIALTIES);
      callbacks.onConnectionStatus(false, info.error);
    }
  );

  const unsubSystem = onSnapshot(
    doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        callbacks.onConnectionStatus(true);
      }
      if (!snapshot.exists()) return;
      const data = snapshot.data() as {
        adminPassword?: unknown;
        minPreferences?: unknown;
        isTrialMode?: unknown;
        trialSeatsBackup?: unknown;
        trialStartedAt?: unknown;
        trialStartedBy?: unknown;
        submissionDeadline?: unknown;
        settings?: SystemSettings;
        tieResolutions?: Record<string, string[]>;
        adminUsers?: unknown;
      };
      const resolvedAdminPassword = resolveAdminPasswordFromDoc(data);
      const adminUsers = sanitizeAdminUsersFromFirestore(data.adminUsers);
      const resolvedMinPreferences = resolveMinPreferences(
        data.minPreferences ?? data.settings?.minPreferences
      );
      const resolvedTrialMode = Boolean(
        data.isTrialMode ?? data.settings?.isTrialMode ?? false
      );
      const resolvedTrialBackup = resolvedTrialMode
        ? sanitizeTrialSeatsBackup(
            data.trialSeatsBackup ?? data.settings?.trialSeatsBackup
          )
        : null;
      const resolvedTrialStartedAt = resolvedTrialMode
        ? String(data.trialStartedAt ?? data.settings?.trialStartedAt ?? '') || null
        : null;
      const resolvedTrialStartedBy = resolvedTrialMode
        ? String(data.trialStartedBy ?? data.settings?.trialStartedBy ?? '') || null
        : null;
      const resolvedSubmissionDeadline = sanitizeSubmissionDeadline(
        data.submissionDeadline !== undefined
          ? data.submissionDeadline
          : data.settings?.submissionDeadline
      );

      if (data.settings) {
        callbacks.onSystemConfigSnapshot(
          {
            ...data.settings,
            adminPassword: resolvedAdminPassword,
            minPreferences: resolvedMinPreferences,
            isTrialMode: resolvedTrialMode,
            trialSeatsBackup: resolvedTrialBackup,
            trialStartedAt: resolvedTrialStartedAt,
            trialStartedBy: resolvedTrialStartedBy,
            submissionDeadline: resolvedSubmissionDeadline,
          },
          data.tieResolutions ?? {},
          adminUsers
        );
      }
    },
    (error) => {
      const info = logFirestoreError(
        error,
        OperationType.GET,
        `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}`
      );
      callbacks.onConnectionStatus(false, info.error);
    }
  );

  const logsQuery = query(
    collection(db, COL_AUDIT_LOGS),
    orderBy('timestamp', 'desc'),
    limit(150)
  );
  const unsubLogs = onSnapshot(
    logsQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        callbacks.onConnectionStatus(true);
      }
      if (snapshot.empty) return;
      const logs = snapshot.docs.map((d) => d.data() as AuditLogEntry);
      callbacks.onAuditLogsSnapshot(logs);
    },
    (error) => {
      const info = logFirestoreError(error, OperationType.GET, COL_AUDIT_LOGS);
      callbacks.onConnectionStatus(false, info.error);
    }
  );

  return () => {
    unsubDoctors();
    unsubSpecs();
    unsubSystem();
    unsubLogs();
  };
}

export async function saveDoctorPreferencesInCloud(
  doctor: Doctor,
  log: AuditLogEntry
): Promise<void> {
  try {
    await commitBatchInChunks([
      {
        type: 'set',
        ref: doc(db, COL_DOCTORS, doctor.id),
        data: serializeDoctor(doctor),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `${COL_DOCTORS}/${doctor.id}`);
    throw error;
  }
}

export interface ChangeDoctorPasswordCloudResult {
  ok: boolean;
  error?: string;
  updatedDoctor?: Doctor;
}

export async function changeDoctorPasswordInCloud(
  doctor: Doctor,
  currentPassword: string,
  newPassword: string,
  log: AuditLogEntry
): Promise<ChangeDoctorPasswordCloudResult> {
  const cleanCurrent = currentPassword.trim();
  const cleanNew = newPassword.trim();
  const doctorRef = doc(db, COL_DOCTORS, doctor.id);

  try {
    const snap = await getDocFromServer(doctorRef);
    const existsInCloud = snap.exists();
    const cloudPassword =
      existsInCloud && typeof snap.data()?.password === 'string'
        ? String(snap.data().password).trim()
        : doctor.password.trim();

    if (cleanCurrent !== cloudPassword) {
      return {
        ok: false,
        error: 'كلمة المرور الحالية غير صحيحة.',
      };
    }

    const updatedDoctor: Doctor = {
      ...doctor,
      password: cleanNew,
    };

    const ops: BatchOp[] = [
      existsInCloud
        ? {
            type: 'update',
            ref: doctorRef,
            data: { password: cleanNew },
          }
        : {
            type: 'set',
            ref: doctorRef,
            data: serializeDoctor(updatedDoctor),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];

    await commitBatchInChunks(ops);
    return {
      ok: true,
      updatedDoctor,
    };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_DOCTORS}/${doctor.id}:password`
    );
    throw error;
  }
}

export interface AdminVerifyResult {
  valid: boolean;
  source: 'firestore' | 'local-fallback';
  storedPassword: string;
}

export async function verifyAdminPasswordFromFirestore(
  enteredPassword: string,
  fallbackLocalPassword?: string
): Promise<AdminVerifyResult> {
  const candidate = enteredPassword.trim();
  try {
    const snap = await getDocFromServer(doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG));
    const storedPassword = snap.exists()
      ? resolveAdminPasswordFromDoc(snap.data())
      : DEFAULT_ADMIN_PASSWORD;
    return {
      valid: candidate === storedPassword,
      source: 'firestore',
      storedPassword,
    };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.GET,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}`
    );
    const fallback =
      fallbackLocalPassword && fallbackLocalPassword.trim().length > 0
        ? fallbackLocalPassword.trim()
        : DEFAULT_ADMIN_PASSWORD;
    return {
      valid: candidate === fallback,
      source: 'local-fallback',
      storedPassword: fallback,
    };
  }
}

export interface SubAdminVerifyResult {
  ok: boolean;
  source: 'firestore' | 'local-fallback';
  session?: AdminSession;
  adminUsers?: AdminUser[];
  error?: string;
}

export async function verifySubAdminLoginFromFirestore(
  username: string,
  password: string,
  fallbackLocalUsers: AdminUser[]
): Promise<SubAdminVerifyResult> {
  try {
    const snap = await getDocFromServer(doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG));
    const cloudUsers = snap.exists()
      ? sanitizeAdminUsersFromFirestore(snap.data()?.adminUsers)
      : fallbackLocalUsers;
    const auth = authenticateSubAdminCredentials(cloudUsers, username, password);
    return {
      ok: auth.ok,
      source: 'firestore',
      session: auth.ok ? auth.session : undefined,
      adminUsers: cloudUsers,
      error: auth.ok ? undefined : auth.error,
    };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.GET,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}`
    );
    const auth = authenticateSubAdminCredentials(fallbackLocalUsers, username, password);
    return {
      ok: auth.ok,
      source: 'local-fallback',
      session: auth.ok ? auth.session : undefined,
      error: auth.ok ? undefined : auth.error,
    };
  }
}

export async function saveAdminUsersInCloud(
  nextAdminUsers: AdminUser[],
  settings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  log: AuditLogEntry
): Promise<void> {
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const systemSnap = await getDocFromServer(systemRef);
    const serializedUsers = nextAdminUsers.map(serializeAdminUser);

    const ops: BatchOp[] = [];
    if (systemSnap.exists()) {
      ops.push({
        type: 'update',
        ref: systemRef,
        data: {
          adminUsers: serializedUsers,
          updatedAt: new Date().toISOString(),
        },
      });
    } else {
      ops.push({
        type: 'set',
        ref: systemRef,
        data: serializeSystemConfig(settings, tieResolutions, nextAdminUsers),
      });
    }

    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });

    await commitBatchInChunks(ops);
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:adminUsers`
    );
    throw error;
  }
}

export async function changeAdminPasswordInCloud(
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  newPassword: string,
  log: AuditLogEntry
): Promise<SystemSettings> {
  const cleanNewPassword = newPassword.trim();
  const nextSettings: SystemSettings = {
    ...currentSettings,
    adminPassword: cleanNewPassword,
  };
  try {
    await commitBatchInChunks([
      {
        type: 'set',
        ref: doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
        data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);
    return nextSettings;
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}`
    );
    throw error;
  }
}

export async function updateSystemConfigInCloud(
  settings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<void> {
  try {
    await commitBatchInChunks([
      {
        type: 'set',
        ref: doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
        data: serializeSystemConfig(settings, tieResolutions, adminUsers),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}`
    );
    throw error;
  }
}

export async function updateMinPreferencesInCloud(
  nextMinPreferences: number,
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<SystemSettings> {
  const normalizedMin = resolveMinPreferences(nextMinPreferences);
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const systemSnap = await getDocFromServer(systemRef);
    const preservedPassword = systemSnap.exists()
      ? resolveAdminPasswordFromDoc(systemSnap.data())
      : resolveAdminPasswordFromDoc({ settings: currentSettings });

    const nextSettings: SystemSettings = {
      ...currentSettings,
      adminPassword: preservedPassword,
      minPreferences: normalizedMin,
    };

    const ops: BatchOp[] = [
      systemSnap.exists()
        ? {
            type: 'update',
            ref: systemRef,
            data: {
              minPreferences: normalizedMin,
              settings: nextSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            type: 'set',
            ref: systemRef,
            data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];

    await commitBatchInChunks(ops);
    return nextSettings;
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:minPreferences`
    );
    throw error;
  }
}

export async function updateSubmissionDeadlineInCloud(
  nextDeadlineIso: string | null,
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<SystemSettings> {
  const normalizedDeadline = sanitizeSubmissionDeadline(nextDeadlineIso);
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const systemSnap = await getDocFromServer(systemRef);
    const preservedPassword = systemSnap.exists()
      ? resolveAdminPasswordFromDoc(systemSnap.data())
      : resolveAdminPasswordFromDoc({ settings: currentSettings });

    const nextSettings: SystemSettings = {
      ...currentSettings,
      adminPassword: preservedPassword,
      submissionDeadline: normalizedDeadline,
    };

    const ops: BatchOp[] = [
      systemSnap.exists()
        ? {
            type: 'update',
            ref: systemRef,
            data: {
              submissionDeadline: normalizedDeadline,
              settings: nextSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            type: 'set',
            ref: systemRef,
            data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];

    await commitBatchInChunks(ops);
    return nextSettings;
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:submissionDeadline`
    );
    throw error;
  }
}

export interface AutoCloseSubmissionCloudResult {
  closed: boolean;
  alreadyClosed: boolean;
  nextSettings?: SystemSettings;
  auditLog?: AuditLogEntry;
}

/**
 * Idempotently closes submission in Firestore when the scheduled deadline reaches 00:00:00.
 * Verifies authoritative server state first and writes a deterministic audit log ID so concurrent
 * browsers never produce duplicate audit entries.
 */
export async function autoCloseSubmissionOnDeadlineInCloud(
  deadlineIso: string,
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[]
): Promise<AutoCloseSubmissionCloudResult> {
  const normalizedTarget = sanitizeSubmissionDeadline(deadlineIso);
  if (!normalizedTarget) {
    return { closed: false, alreadyClosed: false };
  }

  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const systemSnap = await getDocFromServer(systemRef);

    if (systemSnap.exists()) {
      const serverData = systemSnap.data() as {
        submissionDeadline?: unknown;
        settings?: SystemSettings;
      };
      const serverSettings = serverData.settings ?? currentSettings;
      const serverDeadline = sanitizeSubmissionDeadline(
        serverData.submissionDeadline !== undefined
          ? serverData.submissionDeadline
          : serverSettings?.submissionDeadline
      );

      if (!serverSettings.submissionOpen || serverSettings.isFinalized) {
        return { closed: false, alreadyClosed: true };
      }
      if (!serverDeadline || serverDeadline !== normalizedTarget) {
        return { closed: false, alreadyClosed: true };
      }
      if (Date.now() < Date.parse(serverDeadline)) {
        return { closed: false, alreadyClosed: false };
      }

      const preservedPassword = resolveAdminPasswordFromDoc(serverData);
      const nextSettings: SystemSettings = {
        ...serverSettings,
        adminPassword: preservedPassword,
        submissionOpen: false,
        submissionDeadline: null,
      };

      const log: AuditLogEntry = {
        id: buildAutoCloseAuditLogId(serverDeadline),
        timestamp: new Date().toISOString(),
        actorRole: 'system',
        actorName: 'النظام الإلكتروني',
        actionType: 'SUBMISSION_AUTO_CLOSED',
        summary: buildAutoCloseAuditSummary(serverDeadline),
      };

      await commitBatchInChunks([
        {
          type: 'update',
          ref: systemRef,
          data: {
            submissionDeadline: null,
            settings: nextSettings,
            updatedAt: new Date().toISOString(),
          },
        },
        {
          type: 'set',
          ref: doc(db, COL_AUDIT_LOGS, log.id),
          data: serializeAuditLog(log),
        },
      ]);

      return { closed: true, alreadyClosed: false, nextSettings, auditLog: log };
    }

    // Fallback when system/config does not yet exist in cloud
    if (!currentSettings.submissionOpen || currentSettings.isFinalized) {
      return { closed: false, alreadyClosed: true };
    }
    if (Date.now() < Date.parse(normalizedTarget)) {
      return { closed: false, alreadyClosed: false };
    }

    const nextSettings: SystemSettings = {
      ...currentSettings,
      submissionOpen: false,
      submissionDeadline: null,
    };
    const log: AuditLogEntry = {
      id: buildAutoCloseAuditLogId(normalizedTarget),
      timestamp: new Date().toISOString(),
      actorRole: 'system',
      actorName: 'النظام الإلكتروني',
      actionType: 'SUBMISSION_AUTO_CLOSED',
      summary: buildAutoCloseAuditSummary(normalizedTarget),
    };

    await commitBatchInChunks([
      {
        type: 'set',
        ref: systemRef,
        data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);

    return { closed: true, alreadyClosed: false, nextSettings, auditLog: log };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:autoClose`
    );
    throw error;
  }
}

export async function updateSpecialtyInCloud(
  specialty: Specialty,
  log: AuditLogEntry
): Promise<void> {
  try {
    await updateDoc(doc(db, COL_SPECIALTIES, specialty.id), {
      name: specialty.name,
      seats: specialty.seats,
      tags: [...specialty.tags],
    });
    await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SPECIALTIES}/${specialty.id}`
    );
    throw error;
  }
}

export async function addSpecialtyInCloud(
  specialty: Specialty,
  log: AuditLogEntry
): Promise<void> {
  try {
    await setDoc(doc(db, COL_SPECIALTIES, specialty.id), serializeSpecialty(specialty));
    await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.CREATE,
      `${COL_SPECIALTIES}/${specialty.id}`
    );
    throw error;
  }
}

export async function updateSpecialtyDetailsInCloud(
  specialtyId: string,
  updates: { name: string; seats: number },
  log: AuditLogEntry
): Promise<void> {
  try {
    await updateDoc(doc(db, COL_SPECIALTIES, specialtyId), {
      name: updates.name,
      seats: updates.seats,
    });
    await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SPECIALTIES}/${specialtyId}`
    );
    throw error;
  }
}

export interface StartTrialModeCloudResult {
  nextSettings: SystemSettings;
  backupUsed: Record<string, number>;
  preservedExistingBackup: boolean;
}

/**
 * Activates Live Trial Mode for specialty seats in Firestore `system/config`.
 * If a valid backup already exists for an active trial, it is preserved rather than overwritten.
 */
export async function startTrialSeatsModeInCloud(
  specialties: Specialty[],
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  actorName: string,
  log: AuditLogEntry
): Promise<StartTrialModeCloudResult> {
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const [systemSnap, specsSnap] = await Promise.all([
      getDocFromServer(systemRef),
      getDocsFromServer(collection(db, COL_SPECIALTIES)),
    ]);

    const existingData = systemSnap.exists() ? systemSnap.data() : null;
    const existingTrialActive = Boolean(
      existingData?.isTrialMode ?? existingData?.settings?.isTrialMode ?? false
    );
    const existingBackup = existingTrialActive
      ? sanitizeTrialSeatsBackup(
          existingData?.trialSeatsBackup ?? existingData?.settings?.trialSeatsBackup
        )
      : null;

    const authoritativeSpecs: Specialty[] = !specsSnap.empty
      ? specsSnap.docs.map((d) => d.data() as Specialty)
      : specialties;

    const backupUsed = existingBackup ?? buildTrialSeatsBackup(authoritativeSpecs);
    const preservedExistingBackup = Boolean(existingBackup);
    const startedAt =
      (existingTrialActive
        ? String(
            existingData?.trialStartedAt ??
              existingData?.settings?.trialStartedAt ??
              ''
          )
        : '') || new Date().toISOString();
    const startedBy =
      (existingTrialActive
        ? String(
            existingData?.trialStartedBy ??
              existingData?.settings?.trialStartedBy ??
              ''
          )
        : '') || actorName;

    const preservedPassword = systemSnap.exists()
      ? resolveAdminPasswordFromDoc(systemSnap.data())
      : resolveAdminPasswordFromDoc({ settings: currentSettings });

    const nextSettings: SystemSettings = {
      ...currentSettings,
      adminPassword: preservedPassword,
      isTrialMode: true,
      trialSeatsBackup: backupUsed,
      trialStartedAt: startedAt,
      trialStartedBy: startedBy,
    };

    const ops: BatchOp[] = [
      systemSnap.exists()
        ? {
            type: 'update',
            ref: systemRef,
            data: {
              isTrialMode: true,
              trialSeatsBackup: backupUsed,
              trialStartedAt: startedAt,
              trialStartedBy: startedBy,
              settings: nextSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            type: 'set',
            ref: systemRef,
            data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];

    await commitBatchInChunks(ops);

    return {
      nextSettings,
      backupUsed,
      preservedExistingBackup,
    };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:trialStart`
    );
    throw error;
  }
}

export interface RevertTrialModeCloudResult {
  restoredSpecialties: Specialty[];
  nextSettings: SystemSettings;
}

/**
 * Cancels Live Trial Mode and restores every specialty's original seats from `trialSeatsBackup`
 * via atomic Firestore batch updates (never calling deleteDoc), then clears the temporary backup.
 */
export async function revertTrialSeatsModeInCloud(
  specialties: Specialty[],
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<RevertTrialModeCloudResult> {
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const [systemSnap, specsSnap] = await Promise.all([
      getDocFromServer(systemRef),
      getDocsFromServer(collection(db, COL_SPECIALTIES)),
    ]);

    const cloudBackup = systemSnap.exists()
      ? sanitizeTrialSeatsBackup(
          systemSnap.data()?.trialSeatsBackup ??
            systemSnap.data()?.settings?.trialSeatsBackup
        )
      : null;
    const effectiveBackup =
      cloudBackup ?? sanitizeTrialSeatsBackup(currentSettings.trialSeatsBackup);

    if (!effectiveBackup) {
      throw new Error('لم يتم العثور على نسخة احتياطية للمقاعد الأصلية في قاعدة البيانات.');
    }

    const existingSpecIds = new Set(specsSnap.docs.map((d) => d.id));
    const restoredSpecialties = restoreSpecialtiesFromBackup(
      specialties,
      effectiveBackup
    );

    const preservedPassword = systemSnap.exists()
      ? resolveAdminPasswordFromDoc(systemSnap.data())
      : resolveAdminPasswordFromDoc({ settings: currentSettings });

    const nextSettings: SystemSettings = {
      ...currentSettings,
      adminPassword: preservedPassword,
      isTrialMode: false,
      trialSeatsBackup: null,
      trialStartedAt: null,
      trialStartedBy: null,
    };

    const ops: BatchOp[] = restoredSpecialties.map((spec) =>
      existingSpecIds.has(spec.id)
        ? {
            type: 'update',
            ref: doc(db, COL_SPECIALTIES, spec.id),
            data: { seats: spec.seats },
          }
        : {
            type: 'set',
            ref: doc(db, COL_SPECIALTIES, spec.id),
            data: serializeSpecialty(spec),
          }
    );

    ops.push(
      systemSnap.exists()
        ? {
            type: 'update',
            ref: systemRef,
            data: {
              isTrialMode: false,
              trialSeatsBackup: null,
              trialStartedAt: null,
              trialStartedBy: null,
              settings: nextSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            type: 'set',
            ref: systemRef,
            data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
          }
    );

    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });

    await commitBatchInChunks(ops);

    return {
      restoredSpecialties,
      nextSettings,
    };
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:trialRevert`
    );
    throw error;
  }
}

/**
 * Permanently approves the current trial specialty seats as the official configuration,
 * turns off `isTrialMode`, clears `trialSeatsBackup`, and records an audit log entry.
 */
export async function approveTrialSeatsModeInCloud(
  currentSettings: SystemSettings,
  tieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<SystemSettings> {
  try {
    const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
    const systemSnap = await getDocFromServer(systemRef);
    const preservedPassword = systemSnap.exists()
      ? resolveAdminPasswordFromDoc(systemSnap.data())
      : resolveAdminPasswordFromDoc({ settings: currentSettings });

    const nextSettings: SystemSettings = {
      ...currentSettings,
      adminPassword: preservedPassword,
      isTrialMode: false,
      trialSeatsBackup: null,
      trialStartedAt: null,
      trialStartedBy: null,
    };

    const ops: BatchOp[] = [
      systemSnap.exists()
        ? {
            type: 'update',
            ref: systemRef,
            data: {
              isTrialMode: false,
              trialSeatsBackup: null,
              trialStartedAt: null,
              trialStartedBy: null,
              settings: nextSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            type: 'set',
            ref: systemRef,
            data: serializeSystemConfig(nextSettings, tieResolutions, adminUsers),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];

    await commitBatchInChunks(ops);
    return nextSettings;
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_SYSTEM}/${DOC_SYSTEM_CONFIG}:trialApprove`
    );
    throw error;
  }
}

export async function saveDoctorInCloud(
  doctor: Doctor,
  log: AuditLogEntry
): Promise<void> {
  try {
    await commitBatchInChunks([
      {
        type: 'set',
        ref: doc(db, COL_DOCTORS, doctor.id),
        data: serializeDoctor(doctor),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `${COL_DOCTORS}/${doctor.id}`);
    throw error;
  }
}

export async function setDoctorActiveStatusInCloud(
  doctor: Doctor,
  nextIsActive: boolean,
  reason: string,
  log: AuditLogEntry
): Promise<Doctor> {
  const doctorRef = doc(db, COL_DOCTORS, doctor.id);
  const cleanReason = nextIsActive ? '' : reason.trim();
  const deactivatedAt = nextIsActive ? null : new Date().toISOString();
  const updatedDoctor: Doctor = {
    ...doctor,
    isActive: nextIsActive,
    deactivatedAt,
    deactivatedReason: cleanReason,
  };

  try {
    const snap = await getDocFromServer(doctorRef);
    const ops: BatchOp[] = [
      snap.exists()
        ? {
            type: 'update',
            ref: doctorRef,
            data: {
              isActive: nextIsActive,
              deactivatedAt,
              deactivatedReason: cleanReason,
            },
          }
        : {
            type: 'set',
            ref: doctorRef,
            data: serializeDoctor(updatedDoctor),
          },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ];
    await commitBatchInChunks(ops);
    return updatedDoctor;
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_DOCTORS}/${doctor.id}:isActive`
    );
    throw error;
  }
}

export async function deleteDoctorInCloud(
  doctorId: string,
  log: AuditLogEntry
): Promise<void> {
  try {
    await commitBatchInChunks([
      {
        type: 'delete',
        ref: doc(db, COL_DOCTORS, doctorId),
      },
      {
        type: 'set',
        ref: doc(db, COL_AUDIT_LOGS, log.id),
        data: serializeAuditLog(log),
      },
    ]);
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `${COL_DOCTORS}/${doctorId}`);
    throw error;
  }
}

export async function batchUpdateDoctorsInCloud(
  doctors: Doctor[],
  log: AuditLogEntry
): Promise<void> {
  try {
    const ops: BatchOp[] = doctors.map((d) => ({
      type: 'set',
      ref: doc(db, COL_DOCTORS, d.id),
      data: serializeDoctor(d),
    }));
    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });
    await commitBatchInChunks(ops);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, COL_DOCTORS);
    throw error;
  }
}

export async function replaceAllDoctorsInCloud(
  nextDoctors: Doctor[],
  settings: SystemSettings,
  nextTieResolutions: Record<string, string[]>,
  adminUsers: AdminUser[],
  log: AuditLogEntry
): Promise<void> {
  try {
    const existingSnap = await getDocsFromServer(collection(db, COL_DOCTORS));
    const nextIds = new Set(nextDoctors.map((d) => d.id));
    const ops: BatchOp[] = [];

    for (const oldDoc of existingSnap.docs) {
      if (!nextIds.has(oldDoc.id)) {
        ops.push({ type: 'delete', ref: oldDoc.ref });
      }
    }
    for (const d of nextDoctors) {
      ops.push({
        type: 'set',
        ref: doc(db, COL_DOCTORS, d.id),
        data: serializeDoctor(d),
      });
    }
    ops.push({
      type: 'set',
      ref: doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
      data: serializeSystemConfig(settings, nextTieResolutions, adminUsers),
    });
    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });

    await commitBatchInChunks(ops);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, COL_DOCTORS);
    throw error;
  }
}

export async function replaceFullStateInCloud(
  nextState: SystemState,
  log: AuditLogEntry
): Promise<void> {
  try {
    const [existingDocsSnap, existingSpecsSnap] = await Promise.all([
      getDocsFromServer(collection(db, COL_DOCTORS)),
      getDocsFromServer(collection(db, COL_SPECIALTIES)),
    ]);

    const nextDocIds = new Set(nextState.doctors.map((d) => d.id));
    const nextSpecIds = new Set(nextState.specialties.map((s) => s.id));
    const ops: BatchOp[] = [];

    for (const oldDoc of existingDocsSnap.docs) {
      if (!nextDocIds.has(oldDoc.id)) {
        ops.push({ type: 'delete', ref: oldDoc.ref });
      }
    }
    for (const oldSpec of existingSpecsSnap.docs) {
      if (!nextSpecIds.has(oldSpec.id)) {
        ops.push({ type: 'delete', ref: oldSpec.ref });
      }
    }
    for (const d of nextState.doctors) {
      ops.push({
        type: 'set',
        ref: doc(db, COL_DOCTORS, d.id),
        data: serializeDoctor(d),
      });
    }
    for (const s of nextState.specialties) {
      ops.push({
        type: 'set',
        ref: doc(db, COL_SPECIALTIES, s.id),
        data: serializeSpecialty(s),
      });
    }
    ops.push({
      type: 'set',
      ref: doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG),
      data: serializeSystemConfig(
        nextState.settings,
        nextState.tieResolutions,
        nextState.adminUsers ?? []
      ),
    });
    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });

    await commitBatchInChunks(ops);
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'replaceFullStateInCloud');
    throw error;
  }
}

export interface DangerResetCloudResult {
  updatedDoctorsCount: number;
  nextSettings: SystemSettings | null;
}

/**
 * Executes a Danger Zone reset via Firestore `writeBatch` document updates (`update`),
 * never calling `deleteDoc` / `batch.delete`, to remain compatible with Firestore rules
 * and preserve all 143 doctors' identities/GPAs/passwords, 32 specialties, and `adminPassword`.
 */
export async function executeDangerResetInCloud(
  mode: DangerResetMode,
  currentSettings: SystemSettings,
  log: AuditLogEntry
): Promise<DangerResetCloudResult> {
  try {
    const ops: BatchOp[] = [];
    let updatedDoctorsCount = 0;
    let nextSettings: SystemSettings | null = null;

    if (mode === 'clear_preferences' || mode === 'full_cycle_reset') {
      const existingDocsSnap = await getDocsFromServer(collection(db, COL_DOCTORS));
      for (const docSnap of existingDocsSnap.docs) {
        ops.push({
          type: 'update',
          ref: docSnap.ref,
          data: { preferences: [] },
        });
        updatedDoctorsCount++;
      }
    }

    if (mode === 'reset_settings' || mode === 'full_cycle_reset') {
      const systemRef = doc(db, COL_SYSTEM, DOC_SYSTEM_CONFIG);
      const systemSnap = await getDocFromServer(systemRef);
      const preservedPassword = systemSnap.exists()
        ? resolveAdminPasswordFromDoc(systemSnap.data())
        : resolveAdminPasswordFromDoc({ settings: currentSettings });

      nextSettings = resetAllocationSettingsPreservingPassword({
        ...currentSettings,
        adminPassword: preservedPassword,
      });

      if (systemSnap.exists()) {
        ops.push({
          type: 'update',
          ref: systemRef,
          data: {
            adminPassword: nextSettings.adminPassword,
            settings: nextSettings,
            tieResolutions: {},
            updatedAt: new Date().toISOString(),
          },
        });
      } else {
        ops.push({
          type: 'set',
          ref: systemRef,
          data: serializeSystemConfig(nextSettings, {}),
        });
      }
    }

    ops.push({
      type: 'set',
      ref: doc(db, COL_AUDIT_LOGS, log.id),
      data: serializeAuditLog(log),
    });

    await commitBatchInChunks(ops);

    return {
      updatedDoctorsCount,
      nextSettings,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `dangerReset:${mode}`);
    throw error;
  }
}

export async function updateDoctorActiveSessionInCloud(
  doctorId: string,
  activeSessionId: string,
  lastDeviceInfo: DoctorDeviceInfo
): Promise<void> {
  try {
    await updateDoc(doc(db, COL_DOCTORS, doctorId), {
      activeSessionId,
      lastDeviceInfo,
    });
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `${COL_DOCTORS}/${doctorId}:session`);
    throw error;
  }
}

export async function updateDoctorKnownDevicesInCloud(
  doctorId: string,
  payload: {
    activeSessionId?: string;
    lastDeviceInfo: DoctorDeviceInfo;
    knownDevices: KnownDeviceRecord[];
  }
): Promise<void> {
  try {
    const updatePayload: Record<string, unknown> = {
      lastDeviceInfo: payload.lastDeviceInfo,
      knownDevices: payload.knownDevices,
    };
    if (payload.activeSessionId) {
      updatePayload.activeSessionId = payload.activeSessionId;
    }
    await updateDoc(doc(db, COL_DOCTORS, doctorId), updatePayload);
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_DOCTORS}/${doctorId}:knownDevices`
    );
  }
}

export async function writeAuditLogSafeInCloud(log: AuditLogEntry): Promise<void> {
  try {
    await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, `${COL_AUDIT_LOGS}/${log.id}`);
  }
}

export async function resetDoctorSessionAndDevicesInCloud(
  doctorId: string,
  log: AuditLogEntry
): Promise<void> {
  try {
    await updateDoc(doc(db, COL_DOCTORS, doctorId), {
      isActive: true,
      deactivatedAt: null,
      deactivatedReason: '',
      activeSessionId: null,
      lastDeviceInfo: null,
      knownDevices: [],
    });
    await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_DOCTORS}/${doctorId}:resetSessionAndDevices`
    );
    throw error;
  }
}

function mergeDeviceDoctorRefs(
  existing: DeviceProfileDoctorRef[] | undefined,
  doctor: Doctor,
  deviceInfo: DoctorDeviceInfo
): { doctorIds: string[]; doctors: DeviceProfileDoctorRef[] } {
  const list = Array.isArray(existing) ? [...existing] : [];
  const nextRef: DeviceProfileDoctorRef = {
    doctorId: doctor.id,
    doctorName: doctor.fullName,
    lastUsedAt: deviceInfo.loginAt,
    ipAddress: deviceInfo.ipAddress,
  };
  const idx = list.findIndex((item) => item.doctorId === doctor.id);
  if (idx >= 0) {
    list[idx] = nextRef;
  } else {
    list.push(nextRef);
  }
  const doctorIds = Array.from(new Set(list.map((d) => d.doctorId)));
  return { doctorIds, doctors: list };
}

export async function recordDoctorDeviceAndDetectIntruderInCloud(
  doctor: Doctor,
  deviceInfo: DoctorDeviceInfo,
  eventSource: 'login' | 'preferences_updated'
): Promise<{ intruderAlerts: AuditLogEntry[] }> {
  try {
    const persistentRef = doc(db, COL_DEVICE_PROFILES, deviceInfo.persistentDeviceId);
    const hardwareRef = doc(db, COL_DEVICE_PROFILES, deviceInfo.hardwareSignature);

    const [persistentSnap, hardwareSnap] = await Promise.all([
      getDocFromServer(persistentRef),
      getDocFromServer(hardwareRef),
    ]);

    const persistentData = persistentSnap.exists()
      ? (persistentSnap.data() as Partial<DeviceProfileRecord>)
      : null;
    const hardwareData = hardwareSnap.exists()
      ? (hardwareSnap.data() as Partial<DeviceProfileRecord>)
      : null;

    const persistentOthers = (persistentData?.doctors ?? []).filter(
      (d) => d.doctorId !== doctor.id
    );
    const hardwareOthers = (hardwareData?.doctors ?? []).filter(
      (d) => d.doctorId !== doctor.id
    );

    const intruderAlerts: AuditLogEntry[] = [];
    const nowIso = new Date().toISOString();

    if (persistentOthers.length > 0) {
      const suspected = persistentOthers[persistentOthers.length - 1];
      const matchLabel = 'تطابق مؤكد عبر معرّف الجهاز';
      const metadata: IntruderAlertMetadata = {
        affectedDoctorId: doctor.id,
        affectedDoctorName: doctor.fullName,
        suspectedDoctorId: suspected.doctorId,
        suspectedDoctorName: suspected.doctorName,
        matchLevel: 'confirmed_device_id',
        matchLabel,
        deviceLabel: deviceInfo.deviceLabel,
        ipAddress: deviceInfo.ipAddress,
        persistentDeviceId: deviceInfo.persistentDeviceId,
        hardwareSignature: deviceInfo.hardwareSignature,
        detectedAt: nowIso,
        eventSource,
      };
      const log: AuditLogEntry = {
        id: `log_intruder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        actorRole: 'system',
        actorName: 'نظام كشف الدخيل',
        actionType: 'INTRUDER_ALERT',
        summary: `تنبيه أمني (${matchLabel}): تم الدخول لحساب (${doctor.fullName}) من جهاز مرتبط مسبقاً بالطبيب (${suspected.doctorName}) — الجهاز: ${deviceInfo.deviceLabel}${deviceInfo.ipAddress ? ` · IP: ${deviceInfo.ipAddress}` : ''}.`,
        metadata,
      };
      await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
      intruderAlerts.push(log);
    } else if (hardwareOthers.length > 0) {
      const suspected = hardwareOthers[hardwareOthers.length - 1];
      const matchLabel = 'تطابق محتمل عبر البصمة العتادية والـ IP';
      const metadata: IntruderAlertMetadata = {
        affectedDoctorId: doctor.id,
        affectedDoctorName: doctor.fullName,
        suspectedDoctorId: suspected.doctorId,
        suspectedDoctorName: suspected.doctorName,
        matchLevel: 'probable_hardware_ip',
        matchLabel,
        deviceLabel: deviceInfo.deviceLabel,
        ipAddress: deviceInfo.ipAddress,
        persistentDeviceId: deviceInfo.persistentDeviceId,
        hardwareSignature: deviceInfo.hardwareSignature,
        detectedAt: nowIso,
        eventSource,
      };
      const log: AuditLogEntry = {
        id: `log_intruder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        actorRole: 'system',
        actorName: 'نظام كشف الدخيل',
        actionType: 'INTRUDER_ALERT',
        summary: `تنبيه أمني (${matchLabel}): تم الدخول لحساب (${doctor.fullName}) من متصفح/جهاز يطابق البصمة العتادية للطبيب (${suspected.doctorName}) — الجهاز: ${deviceInfo.deviceLabel}${deviceInfo.ipAddress ? ` · IP: ${deviceInfo.ipAddress}` : ''}.`,
        metadata,
      };
      await setDoc(doc(db, COL_AUDIT_LOGS, log.id), serializeAuditLog(log));
      intruderAlerts.push(log);
    }

    const mergedPersistent = mergeDeviceDoctorRefs(
      persistentData?.doctors,
      doctor,
      deviceInfo
    );
    const mergedHardware = mergeDeviceDoctorRefs(
      hardwareData?.doctors,
      doctor,
      deviceInfo
    );

    const persistentRecord: DeviceProfileRecord = {
      id: deviceInfo.persistentDeviceId,
      kind: 'persistent',
      persistentDeviceId: deviceInfo.persistentDeviceId,
      hardwareSignature: deviceInfo.hardwareSignature,
      deviceLabel: deviceInfo.deviceLabel,
      lastIpAddress: deviceInfo.ipAddress,
      lastUsedAt: nowIso,
      doctorIds: mergedPersistent.doctorIds,
      doctors: mergedPersistent.doctors,
    };

    const hardwareRecord: DeviceProfileRecord = {
      id: deviceInfo.hardwareSignature,
      kind: 'hardware',
      persistentDeviceId: deviceInfo.persistentDeviceId,
      hardwareSignature: deviceInfo.hardwareSignature,
      deviceLabel: deviceInfo.deviceLabel,
      lastIpAddress: deviceInfo.ipAddress,
      lastUsedAt: nowIso,
      doctorIds: mergedHardware.doctorIds,
      doctors: mergedHardware.doctors,
    };

    await Promise.all([
      setDoc(persistentRef, persistentRecord, { merge: true }),
      setDoc(hardwareRef, hardwareRecord, { merge: true }),
    ]);

    return { intruderAlerts };
  } catch {
    // Optional deviceProfiles collection may be restricted by Firestore rules;
    // primary detection runs reliably via doctors.knownDevices + auditLogs.
    return { intruderAlerts: [] };
  }
}
