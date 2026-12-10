import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TopNav, AppSection } from './components/TopNav';
import { PublicResultsView } from './components/PublicResultsView';
import { DoctorPortalView } from './components/DoctorPortalView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PrintableReportModal } from './components/PrintableReportModal';
import { TrialModePublicBanner } from './components/TrialModePublicBanner';
import { SubmissionCountdownBanner } from './components/SubmissionCountdownBanner';
import { DoctorPreferencesModal } from './components/DoctorPreferencesModal';
import { createInitialSystemState } from './data/seedData';
import { runGlobalAllocation } from './engine/allocator';
import { testFirestoreConnection } from './firebase';
import {
  addSpecialtyInCloud,
  approveTrialSeatsModeInCloud,
  autoCloseSubmissionOnDeadlineInCloud,
  batchUpdateDoctorsInCloud,
  changeAdminPasswordInCloud,
  changeDoctorPasswordInCloud,
  deleteDoctorInCloud,
  executeDangerResetInCloud,
  recordDoctorDeviceAndDetectIntruderInCloud,
  replaceAllDoctorsInCloud,
  replaceFullStateInCloud,
  resetDoctorSessionAndDevicesInCloud,
  revertTrialSeatsModeInCloud,
  saveAdminUsersInCloud,
  saveDoctorInCloud,
  saveDoctorPreferencesInCloud,
  SeedCloudResult,
  seedInitialDataToFirestore,
  setDoctorActiveStatusInCloud,
  startTrialSeatsModeInCloud,
  subscribeToFirestoreState,
  SyncMissingDoctorsResult,
  syncMissingSeedDoctorsToFirestore,
  updateDoctorKnownDevicesInCloud,
  updateMinPreferencesInCloud,
  updateSpecialtyDetailsInCloud,
  updateSpecialtyInCloud,
  updateSubmissionDeadlineInCloud,
  updateSystemConfigInCloud,
  verifyAdminPasswordFromFirestore,
  verifySubAdminLoginFromFirestore,
  writeAuditLogSafeInCloud,
} from './services/firestoreService';
import {
  AdminSession,
  AdminUser,
  AuditActorRole,
  AuditLogEntry,
  Doctor,
  DoctorDeviceInfo,
  SpecialtyTag,
  SystemState,
} from './types/allocation';
import {
  AdminUserDraftInput,
  createMainAdminSession,
  formatAdminActorName,
  hasAdminPermission,
  isMainAdminSession,
  validateAdminUserDraft,
} from './utils/adminRbac';
import { generateUniquePassword } from './utils/importExport';
import {
  applyDangerResetToState,
  buildDangerResetAuditSummary,
  DANGER_RESET_OPTIONS,
  DangerResetMode,
} from './utils/dangerZone';
import { localPersistenceAdapter } from './utils/storage';
import {
  clearPersistentAdminSession,
  clearPersistentDoctorSession,
  computeMainAdminSessionFingerprint,
  computeSubAdminSessionFingerprint,
  getStoredDoctorActiveSessionId,
  hasRememberedAdminSession,
  hasRememberedDoctorSession,
  loadInitialAdminSession,
  loadInitialDoctorSession,
  savePersistentAdminSession,
  savePersistentDoctorSession,
  verifyPersistentAdminSession,
  verifyPersistentDoctorSession,
} from './utils/persistentSession';
import {
  collectDeviceFingerprint,
  generateActiveSessionId,
  isDifferentDeviceInfo,
} from './utils/deviceFingerprint';
import {
  detectCrossDoctorIntruder,
  upsertKnownDevice,
} from './utils/knownDevices';
import {
  buildDoctorPasswordAuditSummary,
  validateDoctorPasswordChange,
} from './utils/doctorPassword';
import {
  buildDoctorStatusAuditSummary,
  DOCTOR_DEACTIVATED_SESSION_NOTICE,
  isDoctorActive,
} from './utils/doctorStatus';
import {
  buildTrialAuditSummary,
  buildTrialSeatsBackup,
  computeTrialSeatDiffs,
  isTrialModeActive,
} from './utils/trialSeatsMode';
import {
  buildMinPreferencesAuditSummary,
  resolveMinPreferences,
  validateMinPreferencesInput,
} from './utils/allocationViews';
import { buildActiveDynamicRankMap } from './utils/doctorRanking';
import {
  buildDeadlineAuditSummary,
  isSubmissionEffectivelyOpen,
  sanitizeSubmissionDeadline,
  shouldTriggerAutoClose,
} from './utils/submissionDeadline';
import {
  buildNewSpecialtyRecord,
  validateSpecialtyInput,
} from './utils/specialtyManagement';
import { OfficialReportSortMode } from './utils/officialPrintReport';

function makeLog(
  actorRole: AuditActorRole,
  actorName: string,
  actionType: AuditLogEntry['actionType'],
  summary: string
): AuditLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actorRole,
    actorName,
    actionType,
    summary,
  };
}

export default function App() {
  const [state, setState] = useState<SystemState>(() =>
    localPersistenceAdapter.loadState()
  );
  const stateRef = useRef<SystemState>(state);
  stateRef.current = state;

  const [cloudStatus, setCloudStatus] = useState<'connected' | 'disconnected'>(
    'disconnected'
  );
  const [cloudStatusDetail, setCloudStatusDetail] = useState<string>(
    'جارٍ الاتصال بقاعدة بيانات Cloud Firestore...'
  );

  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage?.getItem('kirkuk_active_section');
      if (saved === 'doctor' || saved === 'admin' || saved === 'public') {
        return saved;
      }
    }
    return 'public';
  });
  const initialDoctorBoot = useMemo(() => loadInitialDoctorSession(), []);
  const initialAdminBoot = useMemo(() => loadInitialAdminSession(), []);

  const [loggedInDoctorId, setLoggedInDoctorId] = useState<string | null>(
    initialDoctorBoot.doctorId
  );
  const [activeDoctorSessionId, setActiveDoctorSessionId] = useState<string | null>(
    () => getStoredDoctorActiveSessionId()
  );
  const [previousDeviceLoginWarning, setPreviousDeviceLoginWarning] =
    useState<DoctorDeviceInfo | null>(null);
  const [doctorSessionNotice, setDoctorSessionNotice] = useState<string | null>(
    initialDoctorBoot.expiredNotice
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(
    initialAdminBoot.session
  );
  const adminSessionRef = useRef<AdminSession | null>(adminSession);
  adminSessionRef.current = adminSession;
  const [adminSessionNotice, setAdminSessionNotice] = useState<string | null>(
    initialAdminBoot.expiredNotice
  );
  const [isPrintOpen, setIsPrintOpen] = useState<boolean>(false);
  const [printSortMode, setPrintSortMode] =
    useState<OfficialReportSortMode>('by_gpa');
  const [inspectedDoctorId, setInspectedDoctorId] = useState<string | null>(null);

  const handleOpenPrint = (mode?: OfficialReportSortMode) => {
    if (mode) {
      setPrintSortMode(mode);
    }
    setIsPrintOpen(true);
  };

  // Persist locally as offline/fast-boot cache whenever state changes
  useEffect(() => {
    localPersistenceAdapter.saveState(state);
  }, [state]);

  // Connect to Firebase Cloud Firestore: real-time onSnapshot + smart Auto-Seed
  useEffect(() => {
    let isMounted = true;

    const markConnected = () => {
      if (!isMounted) return;
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
    };

    const markDisconnected = (msg?: string) => {
      if (!isMounted) return;
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        msg || 'تعذر الاتصال بالسحابة — يعمل النظام بالوضع المحلي'
      );
    };

    const verifyAndAutoSeed = async () => {
      const check = await testFirestoreConnection();
      if (!isMounted) return;
      if (!check.connected) {
        markDisconnected(check.errorMessage);
        return;
      }
      markConnected();
      try {
        await seedInitialDataToFirestore({
          onlyIfCompletelyEmpty: true,
          actorName: 'النظام الإلكتروني',
        });
        await syncMissingSeedDoctorsToFirestore({
          actorRole: 'system',
          actorName: 'النظام الإلكتروني',
        });
      } catch (err) {
        markDisconnected(
          err instanceof Error ? err.message : 'تعذر التهيئة التلقائية في Firestore'
        );
      }
    };

    void verifyAndAutoSeed();

    const unsubscribe = subscribeToFirestoreState({
      onDoctorsSnapshot: (doctors) => {
        if (!isMounted) return;
        setState((prev) => ({ ...prev, doctors }));
      },
      onSpecialtiesSnapshot: (specialties) => {
        if (!isMounted) return;
        setState((prev) => ({ ...prev, specialties }));
      },
      onSystemConfigSnapshot: (settings, tieResolutions, adminUsers) => {
        if (!isMounted) return;
        setState((prev) => ({ ...prev, settings, tieResolutions, adminUsers }));
      },
      onAuditLogsSnapshot: (auditLogs) => {
        if (!isMounted) return;
        setState((prev) => ({ ...prev, auditLogs }));
      },
      onConnectionStatus: (connected, errorMessage) => {
        if (connected) {
          markConnected();
        } else {
          markDisconnected(errorMessage);
        }
      },
    });

    const handleOnline = () => {
      void verifyAndAutoSeed();
    };
    const handleOffline = () => {
      markDisconnected('لا يوجد اتصال بالإنترنت');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      isMounted = false;
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Keep active admin/sub-admin session synced & verified live against Firestore
  useEffect(() => {
    const curr = adminSessionRef.current;
    if (!curr) return;
    const verification = verifyPersistentAdminSession(
      curr,
      state.settings.adminPassword,
      state.adminUsers ?? []
    );
    if (!verification.valid) {
      setAdminSession(null);
      clearPersistentAdminSession();
      if (verification.notice) {
        setAdminSessionNotice(verification.notice);
      }
      return;
    }
    if (verification.notice) {
      setAdminSessionNotice(verification.notice);
    }
    if (verification.nextSession !== curr) {
      setAdminSession(verification.nextSession);
    }
  }, [state.settings.adminPassword, state.adminUsers]);

  const restoredTrackedSessionRef = useRef<string | null>(null);
  const pendingSessionSyncRef = useRef<{
    doctorId: string;
    sessionId: string;
    previousRemoteSessionId: string | null;
  } | null>(null);

  const processDoctorDeviceTracking = async (
    doctorId: string,
    eventSource: 'login' | 'session_restore' | 'preferences_updated',
    newSessionId?: string
  ) => {
    const snapshotBefore = stateRef.current;
    const targetDoc = snapshotBefore.doctors.find((d) => d.id === doctorId);
    if (!targetDoc) return;

    const deviceInfo = await collectDeviceFingerprint();
    const nowIso = new Date().toISOString();

    if (
      eventSource === 'login' &&
      isDifferentDeviceInfo(targetDoc.lastDeviceInfo, deviceInfo)
    ) {
      setPreviousDeviceLoginWarning(targetDoc.lastDeviceInfo ?? null);
    }

    const { nextKnownDevices, isNewDeviceForDoctor, previousDeviceName } =
      upsertKnownDevice(targetDoc.knownDevices, deviceInfo, nowIso);

    const updatedDoc: Doctor = {
      ...targetDoc,
      activeSessionId: newSessionId ?? targetDoc.activeSessionId ?? null,
      lastDeviceInfo: deviceInfo,
      knownDevices: nextKnownDevices,
    };

    const newLogs: AuditLogEntry[] = [];

    // Explicit login audit log (isolated try/catch)
    if (eventSource === 'login') {
      const loginLog: AuditLogEntry = {
        id: `log_login_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        actorRole: 'doctor',
        actorName: targetDoc.fullName,
        actionType: 'DOCTOR_LOGIN',
        summary: `تسجيل دخول الطبيب (${targetDoc.fullName}) — الجهاز: ${deviceInfo.deviceLabel}${deviceInfo.ipAddress ? ` · IP: ${deviceInfo.ipAddress}` : ''}.`,
      };
      newLogs.push(loginLog);
      void writeAuditLogSafeInCloud(loginLog);
    }

    // Case A: Same doctor logging in from a second/new device
    if (isNewDeviceForDoctor && previousDeviceName) {
      const multiLog: AuditLogEntry = {
        id: `log_multidev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        actorRole: 'system',
        actorName: 'نظام مراقبة الأجهزة',
        actionType: 'MULTI_DEVICE_ALERT',
        summary: `تنبيه تعدد أجهزة: استخدم الطبيب (${targetDoc.fullName}) جهازاً جديداً (${deviceInfo.deviceLabel}) يختلف عن جهازه السابق (${previousDeviceName})${deviceInfo.ipAddress ? ` · IP: ${deviceInfo.ipAddress}` : ''}.`,
        metadata: {
          alertKind: 'multi_device',
          affectedDoctorId: targetDoc.id,
          affectedDoctorName: targetDoc.fullName,
          suspectedDoctorId: targetDoc.id,
          suspectedDoctorName: targetDoc.fullName,
          matchLevel: 'multi_device',
          matchLabel: 'تعدد أجهزة لنفس الطبيب',
          deviceLabel: deviceInfo.deviceLabel,
          previousDeviceName,
          newDeviceName: deviceInfo.deviceLabel,
          ipAddress: deviceInfo.ipAddress,
          persistentDeviceId: deviceInfo.persistentDeviceId,
          hardwareSignature: deviceInfo.hardwareSignature,
          detectedAt: nowIso,
          eventSource,
        },
      };
      newLogs.push(multiLog);
      void writeAuditLogSafeInCloud(multiLog);
    }

    // Case B: Cross-doctor intruder detection via knownDevices
    const intruderMatch = detectCrossDoctorIntruder(
      targetDoc.id,
      stateRef.current.doctors,
      deviceInfo
    );
    if (intruderMatch) {
      const intruderLog: AuditLogEntry = {
        id: `log_intruder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        actorRole: 'system',
        actorName: 'نظام كشف الدخيل',
        actionType: 'INTRUDER_ALERT',
        summary: `تنبيه كشف دخيل محتمل (${intruderMatch.matchLabel}): تم استخدام حساب (${targetDoc.fullName}) من جهاز مرتبط مسبقاً بالطبيب (${intruderMatch.suspectedDoctor.fullName}) — الجهاز: ${deviceInfo.deviceLabel}${deviceInfo.ipAddress ? ` · IP: ${deviceInfo.ipAddress}` : ''}.`,
        metadata: {
          alertKind: 'intruder',
          affectedDoctorId: targetDoc.id,
          affectedDoctorName: targetDoc.fullName,
          suspectedDoctorId: intruderMatch.suspectedDoctor.id,
          suspectedDoctorName: intruderMatch.suspectedDoctor.fullName,
          matchLevel: intruderMatch.matchLevel,
          matchLabel: intruderMatch.matchLabel,
          deviceLabel: deviceInfo.deviceLabel,
          ipAddress: deviceInfo.ipAddress,
          persistentDeviceId: deviceInfo.persistentDeviceId,
          hardwareSignature: deviceInfo.hardwareSignature,
          detectedAt: nowIso,
          eventSource,
        },
      };
      newLogs.push(intruderLog);
      void writeAuditLogSafeInCloud(intruderLog);
    }

    setState((curr) => ({
      ...curr,
      doctors: curr.doctors.map((d) => (d.id === doctorId ? updatedDoc : d)),
      auditLogs: newLogs.length > 0 ? [...newLogs, ...curr.auditLogs] : curr.auditLogs,
    }));

    // Persist knownDevices + activeSessionId in doctors collection via updateDoc
    await updateDoctorKnownDevicesInCloud(doctorId, {
      activeSessionId: newSessionId,
      lastDeviceInfo: deviceInfo,
      knownDevices: nextKnownDevices,
    });

    // Optional isolated deviceProfiles write (non-blocking if rules restrict it)
    void recordDoctorDeviceAndDetectIntruderInCloud(
      updatedDoc,
      deviceInfo,
      eventSource === 'preferences_updated' ? 'preferences_updated' : 'login'
    ).catch(() => {});
  };

  // Immediately kick out any logged-in doctor if deactivated, password changed, session expired, or logged in from another device
  useEffect(() => {
    if (!loggedInDoctorId) return;

    const currentDoc = state.doctors.find((d) => d.id === loggedInDoctorId);
    const pending = pendingSessionSyncRef.current;
    if (
      pending &&
      pending.doctorId === loggedInDoctorId &&
      pending.sessionId === activeDoctorSessionId
    ) {
      if (currentDoc?.activeSessionId === pending.sessionId) {
        // Firestore has caught up with our new login session
        pendingSessionSyncRef.current = null;
      } else if (
        currentDoc &&
        currentDoc.activeSessionId === pending.previousRemoteSessionId
      ) {
        // Stale pre-login snapshot during active login transition — do not kick out
        return;
      }
    }

    const check = verifyPersistentDoctorSession(
      loggedInDoctorId,
      state.doctors,
      Date.now(),
      activeDoctorSessionId
    );
    if (!check.valid) {
      pendingSessionSyncRef.current = null;
      setLoggedInDoctorId(null);
      setActiveDoctorSessionId(null);
      setPreviousDeviceLoginWarning(null);
      clearPersistentDoctorSession();
      if (check.notice) {
        setDoctorSessionNotice(check.notice);
      }
      return;
    }

    // Track restored Remember Me sessions once per boot/doctor
    const restoreKey = `${loggedInDoctorId}:${activeDoctorSessionId ?? 'restored'}`;
    if (
      state.doctors.length > 0 &&
      restoredTrackedSessionRef.current !== restoreKey
    ) {
      restoredTrackedSessionRef.current = restoreKey;
      void processDoctorDeviceTracking(loggedInDoctorId, 'session_restore');
    }
  }, [loggedInDoctorId, state.doctors, activeDoctorSessionId]);

  const syncWithCloud = (promise: Promise<unknown>) => {
    void promise
      .then(() => {
        setCloudStatus('connected');
        setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      })
      .catch((err) => {
        setCloudStatus('disconnected');
        setCloudStatusDetail(
          err instanceof Error ? err.message : 'تعذر المزامنة مع Firestore'
        );
      });
  };

  const canViewDoctorPreferences = hasAdminPermission(
    adminSession,
    'view_doctor_preferences'
  );

  // Immediately close doctor preferences modal if admin logs out or loses permission
  useEffect(() => {
    if (!canViewDoctorPreferences && inspectedDoctorId !== null) {
      setInspectedDoctorId(null);
    }
  }, [canViewDoctorPreferences, inspectedDoctorId]);

  const activeDynamicRankByDoctorId = useMemo(
    () => buildActiveDynamicRankMap(state.doctors),
    [state.doctors]
  );

  const inspectedDoctor = useMemo(() => {
    if (!canViewDoctorPreferences || !inspectedDoctorId) return null;
    return state.doctors.find((d) => d.id === inspectedDoctorId) ?? null;
  }, [canViewDoctorPreferences, inspectedDoctorId, state.doctors]);

  // Global Recalculation runs automatically & instantaneously on every change
  const allocation = useMemo(
    () =>
      runGlobalAllocation(
        state.specialties,
        state.doctors,
        state.tieResolutions
      ),
    [state.specialties, state.doctors, state.tieResolutions]
  );

  const handleSaveDoctorPreferences = async (
    doctorId: string,
    preferences: string[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const prev = stateRef.current;
    const targetDoc = prev.doctors.find((d) => d.id === doctorId);
    if (!targetDoc) {
      return { ok: false, error: 'لم يتم العثور على سجل الطبيب في النظام.' };
    }
    if (!isDoctorActive(targetDoc)) {
      setLoggedInDoctorId(null);
      clearPersistentDoctorSession();
      setDoctorSessionNotice(DOCTOR_DEACTIVATED_SESSION_NOTICE);
      return { ok: false, error: DOCTOR_DEACTIVATED_SESSION_NOTICE };
    }
    if (!isSubmissionEffectivelyOpen(prev.settings)) {
      return {
        ok: false,
        error: 'تم إغلاق نافذة التقديم أو انتهى الوقت المحدد — لا يمكن حفظ أو تعديل الرغبات حالياً.',
      };
    }
    const specNames = new Map(prev.specialties.map((s) => [s.id, s.name]));
    const topChoices = preferences
      .slice(0, 3)
      .map((id) => specNames.get(id) ?? id)
      .join('، ');
    const log = makeLog(
      'doctor',
      targetDoc.fullName,
      'PREFERENCES_UPDATED',
      `قام الطبيب بتحديث قائمة رغباته (${preferences.length} رغبة — الأوائل: ${topChoices || 'فارغة'}).`
    );

    const updatedDoc: Doctor = { ...targetDoc, preferences: [...preferences] };

    setState((curr) => ({
      ...curr,
      doctors: curr.doctors.map((d) => (d.id === doctorId ? updatedDoc : d)),
      auditLogs: [log, ...curr.auditLogs],
    }));

    try {
      await saveDoctorPreferencesInCloud(updatedDoc, log);
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      void processDoctorDeviceTracking(doctorId, 'preferences_updated');
      return { ok: true };
    } catch (err) {
      console.error('Failed to sync doctor preferences to Firestore:', err);
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ الرغبات في قاعدة البيانات السحابية'
      );
      return {
        ok: false,
        error:
          'تعذر حفظ الرغبات في قاعدة البيانات السحابية. تحقق من اتصال الإنترنت وحاول مجدداً.',
      };
    }
  };

  const handleChangeDoctorPassword = async (
    doctorId: string,
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!loggedInDoctorId || loggedInDoctorId !== doctorId) {
      return {
        ok: false,
        error: 'يجب تسجيل الدخول أولاً لتغيير كلمة المرور الخاصة بحسابك.',
      };
    }

    const prev = stateRef.current;
    const targetDoc = prev.doctors.find((d) => d.id === doctorId);
    if (!targetDoc) {
      return {
        ok: false,
        error: 'لم يتم العثور على سجل الطبيب في النظام.',
      };
    }
    if (!isDoctorActive(targetDoc)) {
      setLoggedInDoctorId(null);
      clearPersistentDoctorSession();
      setDoctorSessionNotice(DOCTOR_DEACTIVATED_SESSION_NOTICE);
      return {
        ok: false,
        error: DOCTOR_DEACTIVATED_SESSION_NOTICE,
      };
    }

    const validation = validateDoctorPasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!validation.valid) {
      return {
        ok: false,
        error: validation.error,
      };
    }

    const log = makeLog(
      'doctor',
      targetDoc.fullName,
      'DOCTOR_PASSWORD_CHANGED',
      buildDoctorPasswordAuditSummary(targetDoc.fullName)
    );

    try {
      const cloudRes = await changeDoctorPasswordInCloud(
        targetDoc,
        currentPassword,
        newPassword,
        log
      );

      if (!cloudRes.ok || !cloudRes.updatedDoctor) {
        return {
          ok: false,
          error: cloudRes.error ?? 'كلمة المرور الحالية غير صحيحة.',
        };
      }

      const nextDoc = cloudRes.updatedDoctor;
      setState((curr) => ({
        ...curr,
        doctors: curr.doctors.map((d) =>
          d.id === doctorId ? { ...d, password: nextDoc.password } : d
        ),
        auditLogs: [log, ...curr.auditLogs],
      }));
      savePersistentDoctorSession(nextDoc, hasRememberedDoctorSession());
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر تحديث كلمة المرور في قاعدة البيانات السحابية'
      );
      return {
        ok: false,
        error:
          'تعذر حفظ كلمة المرور الجديدة في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleToggleSubmission = () => {
    if (!hasAdminPermission(adminSessionRef.current, 'approve_results')) return;
    const prev = stateRef.current;
    const nextOpen = !prev.settings.submissionOpen;
    const existingDeadline = sanitizeSubmissionDeadline(prev.settings.submissionDeadline);
    // If admin manually reopens submission while an old expired deadline is stored, clear it so it doesn't immediately auto-close again
    const shouldClearExpired =
      nextOpen && existingDeadline !== null && Date.now() >= Date.parse(existingDeadline);
    const nextSettings = {
      ...prev.settings,
      submissionOpen: nextOpen,
      submissionDeadline: shouldClearExpired ? null : existingDeadline,
    };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'SUBMISSION_TOGGLED',
      nextOpen
        ? 'فتح نافذة تعديل الرغبات للأطباء.'
        : 'إغلاق نافذة تعديل الرغبات للأطباء.'
    );

    setState((curr) => ({
      ...curr,
      settings: nextSettings,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(
      updateSystemConfigInCloud(
        nextSettings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleUpdateSubmissionDeadline = async (
    nextDeadlineIso: string | null
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'approve_results')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية تحديد موعد إغلاق التقديم التلقائي.',
      };
    }
    const cleanDeadline = sanitizeSubmissionDeadline(nextDeadlineIso);
    if (nextDeadlineIso !== null && !cleanDeadline) {
      return {
        ok: false,
        error: 'صيغة تاريخ ووقت الإغلاق غير صالحة.',
      };
    }
    if (cleanDeadline && Date.parse(cleanDeadline) <= Date.now() + 5000) {
      return {
        ok: false,
        error: 'يجب أن يكون موعد إغلاق التقديم في المستقبل.',
      };
    }

    const prev = stateRef.current;
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'SUBMISSION_DEADLINE_UPDATED',
      buildDeadlineAuditSummary(cleanDeadline)
    );

    try {
      const nextSettings = await updateSubmissionDeadlineInCloud(
        cleanDeadline,
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      );
      setState((curr) => ({
        ...curr,
        settings: nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      if (hasRememberedAdminSession() && adminSessionRef.current?.kind === 'main_admin') {
        savePersistentAdminSession(
          adminSessionRef.current,
          computeMainAdminSessionFingerprint(nextSettings.adminPassword),
          true
        );
      }
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ موعد الإغلاق التلقائي في Firestore'
      );
      return {
        ok: false,
        error:
          'تعذر حفظ موعد الإغلاق التلقائي في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const autoCloseInFlightRef = useRef<string | null>(null);

  const handleDeadlineAutoClose = async (deadlineIso: string) => {
    const clean = sanitizeSubmissionDeadline(deadlineIso);
    if (!clean) return;
    if (autoCloseInFlightRef.current === clean) return;
    const prev = stateRef.current;
    if (!shouldTriggerAutoClose(prev.settings, Date.now())) return;

    autoCloseInFlightRef.current = clean;
    try {
      const res = await autoCloseSubmissionOnDeadlineInCloud(
        clean,
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? []
      );
      if (res.closed && res.nextSettings) {
        setState((curr) => ({
          ...curr,
          settings: res.nextSettings!,
          auditLogs:
            res.auditLog && !curr.auditLogs.some((l) => l.id === res.auditLog!.id)
              ? [res.auditLog, ...curr.auditLogs]
              : curr.auditLogs,
        }));
      }
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
    } catch (err) {
      console.error('Failed to auto-close submission on deadline:', err);
      autoCloseInFlightRef.current = null;
    }
  };

  const handleToggleFinalized = () => {
    if (!hasAdminPermission(adminSessionRef.current, 'approve_results')) return;
    const prev = stateRef.current;
    const nextFinalized = !prev.settings.isFinalized;
    const nextSettings = {
      ...prev.settings,
      isFinalized: nextFinalized,
      submissionOpen: nextFinalized ? false : prev.settings.submissionOpen,
      finalizedAt: nextFinalized ? new Date().toISOString() : null,
    };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'FINALIZED_TOGGLED',
      nextFinalized
        ? 'الاعتماد النهائي لنتائج التوزيع الإلكتروني وإيقاف التعديلات.'
        : 'إلغاء الاعتماد النهائي وإعادة النتائج إلى وضع المسودة الحية.'
    );

    setState((curr) => ({
      ...curr,
      settings: nextSettings,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(
      updateSystemConfigInCloud(
        nextSettings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleToggleShowTags = () => {
    if (
      !hasAdminPermission(adminSessionRef.current, 'approve_results') &&
      !hasAdminPermission(adminSessionRef.current, 'manage_seats')
    ) {
      return;
    }
    const prev = stateRef.current;
    const nextShow = !prev.settings.showTagsPublicly;
    const nextSettings = { ...prev.settings, showTagsPublicly: nextShow };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TAGS_UPDATED',
      nextShow
        ? 'إظهار وسوم الاختصاصات في الواجهة العامة.'
        : 'إخفاء وسوم الاختصاصات في الواجهة العامة.'
    );

    setState((curr) => ({
      ...curr,
      settings: nextSettings,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(
      updateSystemConfigInCloud(
        nextSettings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleUpdateMinPreferences = async (
    nextMin: number
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'edit_min_preferences')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية تعديل الحد الأدنى لعدد الاختيارات.',
      };
    }
    const prev = stateRef.current;
    const maxSpecs = Math.max(1, prev.specialties.length);
    const validation = validateMinPreferencesInput(nextMin, maxSpecs);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }
    const prevMin = resolveMinPreferences(prev.settings.minPreferences, maxSpecs);
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'MIN_PREFERENCES_UPDATED',
      buildMinPreferencesAuditSummary(prevMin, validation.value)
    );

    try {
      const nextSettings = await updateMinPreferencesInCloud(
        validation.value,
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      );
      setState((curr) => ({
        ...curr,
        settings: nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      if (hasRememberedAdminSession() && adminSessionRef.current?.kind === 'main_admin') {
        savePersistentAdminSession(
          adminSessionRef.current,
          computeMainAdminSessionFingerprint(nextSettings.adminPassword),
          true
        );
      }
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ الحد الأدنى للاختيارات في Firestore'
      );
      return {
        ok: false,
        error:
          'تعذر حفظ الحد الأدنى للاختيارات في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleResolveTie = (conflictId: string, orderedDoctorIds: string[]) => {
    if (!hasAdminPermission(adminSessionRef.current, 'resolve_ties')) return;
    const prev = stateRef.current;
    const [gpaKey, specId] = conflictId.split('__');
    const specName = prev.specialties.find((s) => s.id === specId)?.name ?? specId;
    const winnerDoc = prev.doctors.find((d) => d.id === orderedDoctorIds[0]);
    const nextTieResolutions = {
      ...prev.tieResolutions,
      [conflictId]: orderedDoctorIds,
    };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TIE_RESOLVED',
      `حسم التعادل اليدوي لاختصاص ${specName} (معدل ${gpaKey}) بمنح الأولوية لـ ${winnerDoc?.fullName ?? orderedDoctorIds[0]}.`
    );

    setState((curr) => ({
      ...curr,
      tieResolutions: nextTieResolutions,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(
      updateSystemConfigInCloud(
        prev.settings,
        nextTieResolutions,
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleResetTieResolution = (conflictId: string) => {
    if (!hasAdminPermission(adminSessionRef.current, 'resolve_ties')) return;
    const prev = stateRef.current;
    const nextTieResolutions = { ...prev.tieResolutions };
    delete nextTieResolutions[conflictId];
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TIE_RESET',
      `إلغاء قرار كسر التعادل اليدوي (${conflictId}).`
    );

    setState((curr) => ({
      ...curr,
      tieResolutions: nextTieResolutions,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(
      updateSystemConfigInCloud(
        prev.settings,
        nextTieResolutions,
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleUpdateSpecialtySeats = (specId: string, seats: number) => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) return;
    const prev = stateRef.current;
    const target = prev.specialties.find((s) => s.id === specId);
    if (!target || target.seats === seats) return;
    const updatedSpec = { ...target, seats };
    const trialPrefix = isTrialModeActive(prev.settings) ? '[وضع تجريبي] ' : '';
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'SEATS_UPDATED',
      `${trialPrefix}تعديل مقاعد اختصاص ${target.name} من ${target.seats} إلى ${seats}.`
    );

    setState((curr) => ({
      ...curr,
      specialties: curr.specialties.map((s) => (s.id === specId ? updatedSpec : s)),
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(updateSpecialtyInCloud(updatedSpec, log));
  };

  const handleAddSpecialty = async (
    name: string,
    seats: number
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية إدارة المقاعد والاختصاصات.',
      };
    }
    const prev = stateRef.current;
    const validation = validateSpecialtyInput(
      { name, seats },
      prev.specialties
    );
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }
    const newSpec = buildNewSpecialtyRecord(
      validation.name,
      validation.seats,
      prev.specialties
    );
    const actorName = formatAdminActorName(adminSessionRef.current);
    const trialPrefix = isTrialModeActive(prev.settings) ? '[وضع تجريبي] ' : '';
    const log = makeLog(
      'admin',
      actorName,
      'SPECIALTY_ADDED',
      `${trialPrefix}إضافة اختصاص جديد: ${newSpec.name} بعدد (${newSpec.seats}) مقعداً (ت: ${newSpec.order}).`
    );

    try {
      await addSpecialtyInCloud(newSpec, log);
      setState((curr) => ({
        ...curr,
        specialties: curr.specialties.some((s) => s.id === newSpec.id)
          ? curr.specialties
          : [...curr.specialties, newSpec].sort((a, b) => a.order - b.order),
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر إضافة الاختصاص في Firestore'
      );
      return {
        ok: false,
        error: 'تعذر حفظ الاختصاص الجديد في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleUpdateSpecialtyDetails = async (
    specId: string,
    name: string,
    seats: number
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية إدارة المقاعد والاختصاصات.',
      };
    }
    const prev = stateRef.current;
    const target = prev.specialties.find((s) => s.id === specId);
    if (!target) {
      return { ok: false, error: 'لم يتم العثور على الاختصاص المطلوب تعديله.' };
    }
    const validation = validateSpecialtyInput(
      { name, seats },
      prev.specialties,
      specId
    );
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }
    const updatedSpec = {
      ...target,
      name: validation.name,
      seats: validation.seats,
    };
    const actorName = formatAdminActorName(adminSessionRef.current);
    const trialPrefix = isTrialModeActive(prev.settings) ? '[وضع تجريبي] ' : '';
    const changes: string[] = [];
    if (target.name !== updatedSpec.name) {
      changes.push(`الاسم من "${target.name}" إلى "${updatedSpec.name}"`);
    }
    if (target.seats !== updatedSpec.seats) {
      changes.push(`المقاعد من ${target.seats} إلى ${updatedSpec.seats}`);
    }
    const summaryText =
      changes.length > 0
        ? `${trialPrefix}تعديل اختصاص (${updatedSpec.name}): ${changes.join('، ')}.`
        : `${trialPrefix}تحديث بيانات اختصاص ${updatedSpec.name} دون تغيير.`;
    const log = makeLog('admin', actorName, 'SPECIALTY_UPDATED', summaryText);

    try {
      await updateSpecialtyDetailsInCloud(
        specId,
        { name: updatedSpec.name, seats: updatedSpec.seats },
        log
      );
      setState((curr) => ({
        ...curr,
        specialties: curr.specialties.map((s) =>
          s.id === specId ? updatedSpec : s
        ),
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر تعديل الاختصاص في Firestore'
      );
      return {
        ok: false,
        error: 'تعذر تحديث بيانات الاختصاص في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleToggleSpecialtyTag = (specId: string, tag: SpecialtyTag) => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) return;
    const prev = stateRef.current;
    const target = prev.specialties.find((s) => s.id === specId);
    if (!target) return;
    const exists = target.tags.includes(tag);
    const nextTags = exists
      ? target.tags.filter((t) => t !== tag)
      : [...target.tags, tag];
    const updatedSpec = { ...target, tags: nextTags };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TAGS_UPDATED',
      `${exists ? 'إزالة' : 'إضافة'} وسم (${tag}) لاختصاص ${target.name}.`
    );

    setState((curr) => ({
      ...curr,
      specialties: curr.specialties.map((s) => (s.id === specId ? updatedSpec : s)),
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(updateSpecialtyInCloud(updatedSpec, log));
  };

  const handleStartTrialMode = async (): Promise<{
    ok: boolean;
    error?: string;
    preservedExistingBackup?: boolean;
  }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية إدارة المقاعد والاختصاصات لتفعيل الوضع التجريبي.',
      };
    }
    const prev = stateRef.current;
    const actorName = formatAdminActorName(adminSessionRef.current);
    const backupPreview =
      isTrialModeActive(prev.settings) && prev.settings.trialSeatsBackup
        ? prev.settings.trialSeatsBackup
        : buildTrialSeatsBackup(prev.specialties);
    const summary = computeTrialSeatDiffs(prev.specialties, backupPreview);
    const log = makeLog(
      'admin',
      actorName,
      'TRIAL_MODE_STARTED',
      buildTrialAuditSummary('start', summary)
    );

    try {
      const res = await startTrialSeatsModeInCloud(
        prev.specialties,
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        actorName,
        log
      );
      setState((curr) => ({
        ...curr,
        settings: res.nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true, preservedExistingBackup: res.preservedExistingBackup };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر تفعيل الوضع التجريبي في Firestore'
      );
      return {
        ok: false,
        error:
          'تعذر تفعيل الوضع التجريبي وحفظ النسخة الاحتياطية في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleRevertTrialMode = async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية إدارة المقاعد والاختصاصات لاسترجاع المقاعد الأصلية.',
      };
    }
    const prev = stateRef.current;
    const summary = computeTrialSeatDiffs(
      prev.specialties,
      prev.settings.trialSeatsBackup
    );
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TRIAL_MODE_REVERTED',
      buildTrialAuditSummary('revert', summary)
    );

    try {
      const res = await revertTrialSeatsModeInCloud(
        prev.specialties,
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      );
      setState((curr) => ({
        ...curr,
        specialties: res.restoredSpecialties,
        settings: res.nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر استرجاع المقاعد الأصلية في Firestore'
      );
      return {
        ok: false,
        error:
          err instanceof Error && err.message.includes('نسخة احتياطية')
            ? err.message
            : 'تعذر استرجاع المقاعد الأصلية في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleApproveTrialMode = async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_seats')) {
      return {
        ok: false,
        error: 'لا تملك صلاحية إدارة المقاعد والاختصاصات لاعتماد التعديل التجريبي.',
      };
    }
    const prev = stateRef.current;
    const summary = computeTrialSeatDiffs(
      prev.specialties,
      prev.settings.trialSeatsBackup
    );
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'TRIAL_MODE_APPROVED',
      buildTrialAuditSummary('approve', summary)
    );

    try {
      const nextSettings = await approveTrialSeatsModeInCloud(
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        log
      );
      setState((curr) => ({
        ...curr,
        settings: nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      if (hasRememberedAdminSession() && adminSessionRef.current?.kind === 'main_admin') {
        savePersistentAdminSession(
          adminSessionRef.current,
          computeMainAdminSessionFingerprint(nextSettings.adminPassword),
          true
        );
      }
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر اعتماد التعديل التجريبي في Firestore'
      );
      return {
        ok: false,
        error:
          'تعذر اعتماد التعديل التجريبي نهائياً في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleGenerateAllPasswords = () => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) return;
    const prev = stateRef.current;
    const nextDoctors = prev.doctors.map((d, idx) => ({
      ...d,
      password: generateUniquePassword(d.seq + idx + 7),
    }));
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'PASSWORDS_GENERATED',
      `توليد كلمات مرور فردية جديدة لجميع الأطباء (${prev.doctors.length} طبيباً).`
    );

    setState((curr) => ({
      ...curr,
      doctors: nextDoctors,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(batchUpdateDoctorsInCloud(nextDoctors, log));
  };

  const handleSaveDoctor = (doctor: Doctor, isNew: boolean) => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) return;
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'DOCTOR_SAVED',
      `${isNew ? 'إضافة طبيب جديد' : 'تعديل بيانات الطبيب'}: ${doctor.fullName} (المعدل ${Number(doctor.gpa.toFixed(5))}).`
    );

    setState((curr) => ({
      ...curr,
      doctors: isNew
        ? [...curr.doctors, doctor]
        : curr.doctors.map((d) => (d.id === doctor.id ? doctor : d)),
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(saveDoctorInCloud(doctor, log));
  };

  const handleSetDoctorActiveStatus = async (
    doctorId: string,
    nextIsActive: boolean,
    reason = ''
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) {
      return { ok: false, error: 'لا تملك صلاحية إدارة حسابات الأطباء.' };
    }
    const prev = stateRef.current;
    const target = prev.doctors.find((d) => d.id === doctorId);
    if (!target) {
      return { ok: false, error: 'لم يتم العثور على سجل الطبيب المطلوب.' };
    }

    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      nextIsActive ? 'DOCTOR_REACTIVATED' : 'DOCTOR_DEACTIVATED',
      buildDoctorStatusAuditSummary(
        nextIsActive ? 'reactivate' : 'deactivate',
        target,
        reason
      )
    );

    try {
      const updatedDoctor = await setDoctorActiveStatusInCloud(
        target,
        nextIsActive,
        reason,
        log
      );

      setState((curr) => ({
        ...curr,
        doctors: curr.doctors.map((d) => (d.id === doctorId ? updatedDoctor : d)),
        auditLogs: [log, ...curr.auditLogs],
      }));

      if (!nextIsActive && loggedInDoctorId === doctorId) {
        setLoggedInDoctorId(null);
        clearPersistentDoctorSession();
        setDoctorSessionNotice(DOCTOR_DEACTIVATED_SESSION_NOTICE);
      }

      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error
          ? err.message
          : 'تعذر تحديث حالة حساب الطبيب في Firestore'
      );
      return {
        ok: false,
        error:
          'تعذر تحديث حالة حساب الطبيب في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleDeleteDoctor = (doctorId: string) => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) return;
    const prev = stateRef.current;
    const target = prev.doctors.find((d) => d.id === doctorId);
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'DOCTOR_SAVED',
      `حذف سجل الطبيب: ${target?.fullName ?? doctorId}.`
    );

    setState((curr) => ({
      ...curr,
      doctors: curr.doctors.filter((d) => d.id !== doctorId),
      auditLogs: [log, ...curr.auditLogs],
    }));

    if (loggedInDoctorId === doctorId) {
      setLoggedInDoctorId(null);
      clearPersistentDoctorSession();
    }

    syncWithCloud(deleteDoctorInCloud(doctorId, log));
  };

  const handleResetDoctorSessionAndDevices = async (
    doctorId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) {
      return { ok: false, error: 'لا تملك صلاحية إدارة حسابات الأطباء.' };
    }
    const prev = stateRef.current;
    const target = prev.doctors.find((d) => d.id === doctorId);
    if (!target) {
      return { ok: false, error: 'لم يتم العثور على سجل الطبيب المطلوب.' };
    }
    const actorName = formatAdminActorName(adminSessionRef.current);
    const log = makeLog(
      'admin',
      actorName,
      'DOCTOR_REACTIVATED',
      `إعادة ضبط الجلسة والأجهزة وفك الحظر لحساب الطبيب: ${target.fullName} (إعادة التفعيل وتصفير activeSessionId وknownDevices).`
    );

    try {
      await resetDoctorSessionAndDevicesInCloud(doctorId, log);
      setState((curr) => ({
        ...curr,
        doctors: curr.doctors.map((d) =>
          d.id === doctorId
            ? {
                ...d,
                isActive: true,
                deactivatedAt: null,
                deactivatedReason: '',
                activeSessionId: null,
                lastDeviceInfo: null,
                knownDevices: [],
              }
            : d
        ),
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر إعادة ضبط الجلسة والأجهزة في Firestore'
      );
      return {
        ok: false,
        error: 'تعذر إعادة ضبط الجلسة والأجهزة في قاعدة البيانات السحابية. حاول مجدداً.',
      };
    }
  };

  const handleImportDoctorsList = (doctors: Doctor[], sourceLabel: string) => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) return;
    const prev = stateRef.current;
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'DATA_IMPORTED',
      `استيراد ${doctors.length} طبيباً من ${sourceLabel} وإعادة تشغيل التوزيع العام.`
    );

    setState((curr) => ({
      ...curr,
      doctors,
      tieResolutions: {},
      auditLogs: [log, ...curr.auditLogs],
    }));
    setLoggedInDoctorId(null);
    clearPersistentDoctorSession();

    syncWithCloud(
      replaceAllDoctorsInCloud(
        doctors,
        prev.settings,
        {},
        prev.adminUsers ?? [],
        log
      )
    );
  };

  const handleRestoreFullState = (newState: SystemState) => {
    if (!hasAdminPermission(adminSessionRef.current, 'reset_system')) return;
    const prev = stateRef.current;
    const normalizedNewState: SystemState = {
      ...newState,
      adminUsers:
        Array.isArray(newState.adminUsers) && newState.adminUsers.length > 0
          ? newState.adminUsers
          : prev.adminUsers ?? [],
    };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'DATA_IMPORTED',
      `استعادة نسخة احتياطية كاملة (${normalizedNewState.doctors.length} طبيباً، ${normalizedNewState.specialties.length} اختصاصاً).`
    );

    setState({
      ...normalizedNewState,
      auditLogs: [log, ...normalizedNewState.auditLogs],
    });
    setLoggedInDoctorId(null);
    clearPersistentDoctorSession();

    syncWithCloud(replaceFullStateInCloud(normalizedNewState, log));
  };

  const handleResetToDefaults = () => {
    if (!hasAdminPermission(adminSessionRef.current, 'reset_system')) return;
    const prev = stateRef.current;
    const fresh: SystemState = {
      ...createInitialSystemState(),
      adminUsers: prev.adminUsers ?? [],
      settings: {
        ...createInitialSystemState().settings,
        adminPassword: prev.settings.adminPassword,
      },
    };
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'SYSTEM_RESET',
      'إعادة تعيين جميع بيانات النظام إلى الوضع الأساسي الافتراضي.'
    );

    setState({
      ...fresh,
      auditLogs: [log, ...fresh.auditLogs],
    });
    setLoggedInDoctorId(null);
    clearPersistentDoctorSession();

    syncWithCloud(replaceFullStateInCloud(fresh, log));
  };

  const handleSeedCloudDatabase = async (): Promise<SeedCloudResult> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) {
      throw new Error('يتطلب هذا الإجراء صلاحية إدارة الأطباء.');
    }
    try {
      const result = await seedInitialDataToFirestore({
        onlyIfCompletelyEmpty: false,
        actorName: formatAdminActorName(adminSessionRef.current),
      });
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return result;
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر الرفع إلى Firestore'
      );
      throw err;
    }
  };

  const handleSyncMissingDoctors = async (): Promise<SyncMissingDoctorsResult> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_doctors')) {
      throw new Error('يتطلب هذا الإجراء صلاحية إدارة الأطباء.');
    }
    try {
      const result = await syncMissingSeedDoctorsToFirestore({
        actorRole: 'admin',
        actorName: formatAdminActorName(adminSessionRef.current),
      });
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return result;
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر مزامنة الأطباء الجدد في Firestore'
      );
      throw err;
    }
  };

  const handleLoginMainAdmin = async (
    enteredPassword: string,
    rememberMe = true
  ): Promise<{ ok: boolean; error?: string }> => {
    const result = await verifyAdminPasswordFromFirestore(
      enteredPassword,
      stateRef.current.settings.adminPassword
    );
    if (result.source === 'firestore') {
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      if (stateRef.current.settings.adminPassword !== result.storedPassword) {
        setState((curr) => ({
          ...curr,
          settings: {
            ...curr.settings,
            adminPassword: result.storedPassword,
          },
        }));
      }
    }
    if (!result.valid) {
      return { ok: false, error: 'كلمة مرور المدير الرئيسي غير صحيحة.' };
    }
    const nextSession = createMainAdminSession();
    setAdminSessionNotice(null);
    setAdminSession(nextSession);
    savePersistentAdminSession(
      nextSession,
      computeMainAdminSessionFingerprint(result.storedPassword),
      rememberMe
    );
    return { ok: true };
  };

  const handleLoginSubAdmin = async (
    username: string,
    password: string,
    rememberMe = true
  ): Promise<{ ok: boolean; error?: string }> => {
    const result = await verifySubAdminLoginFromFirestore(
      username,
      password,
      stateRef.current.adminUsers ?? []
    );
    if (result.source === 'firestore') {
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      if (result.adminUsers) {
        const fetchedUsers = result.adminUsers;
        setState((curr) => ({
          ...curr,
          adminUsers: fetchedUsers,
        }));
      }
    }
    if (!result.ok || !result.session) {
      return {
        ok: false,
        error: result.error ?? 'اسم المستخدم أو كلمة المرور الخاصة بالمشرف غير صحيحة.',
      };
    }
    const usersPool = result.adminUsers ?? stateRef.current.adminUsers ?? [];
    const matchedUser = usersPool.find((u) => u.id === result.session!.adminUserId);
    setAdminSessionNotice(null);
    setAdminSession(result.session);
    if (matchedUser) {
      savePersistentAdminSession(
        result.session,
        computeSubAdminSessionFingerprint(matchedUser),
        rememberMe
      );
    }
    return { ok: true };
  };

  const handleVerifyAdminPasswordForAction = async (
    enteredPassword: string
  ): Promise<boolean> => {
    const clean = enteredPassword.trim();
    if (!clean) return false;

    const currentSession = adminSessionRef.current;
    if (currentSession?.kind === 'sub_admin') {
      const subUser = (stateRef.current.adminUsers ?? []).find(
        (u) => u.id === currentSession.adminUserId && u.isActive
      );
      if (subUser && subUser.password === clean) {
        return true;
      }
    }

    const result = await verifyAdminPasswordFromFirestore(
      clean,
      stateRef.current.settings.adminPassword
    );
    return result.valid;
  };

  const handleSaveAdminUser = async (
    draft: AdminUserDraftInput,
    editingUserId?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_admins')) {
      return { ok: false, error: 'لا تملك صلاحية إدارة حسابات الإدارة.' };
    }
    const prev = stateRef.current;
    const existingUsers = prev.adminUsers ?? [];
    const validation = validateAdminUserDraft(draft, existingUsers, editingUserId);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    const now = new Date().toISOString();
    const norm = validation.normalized;
    let nextUsers: AdminUser[];
    let summaryText: string;

    if (editingUserId) {
      const target = existingUsers.find((u) => u.id === editingUserId);
      if (!target) {
        return { ok: false, error: 'الحساب الإداري المطلوب تعديله غير موجود.' };
      }
      const updatedUser: AdminUser = {
        ...target,
        ...norm,
        updatedAt: now,
      };
      nextUsers = existingUsers.map((u) => (u.id === editingUserId ? updatedUser : u));
      summaryText = `تعديل بيانات وصلاحيات الحساب الإداري: ${updatedUser.fullName} (${updatedUser.username}) — الصلاحيات (${updatedUser.permissions.length}) — الحالة: ${updatedUser.isActive ? 'نشط' : 'موقوف'}.`;
    } else {
      const createdUser: AdminUser = {
        id: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...norm,
        createdAt: now,
        updatedAt: now,
      };
      nextUsers = [...existingUsers, createdUser];
      summaryText = `إضافة حساب إداري جديد: ${createdUser.fullName} (${createdUser.roleTitle} · ${createdUser.username}) بصلاحيات (${createdUser.permissions.length}).`;
    }

    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'ADMIN_USERS_UPDATED',
      summaryText
    );

    try {
      await saveAdminUsersInCloud(nextUsers, prev.settings, prev.tieResolutions, log);
      setState((curr) => ({
        ...curr,
        adminUsers: nextUsers,
        auditLogs: [log, ...curr.auditLogs],
      }));
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch {
      setCloudStatus('disconnected');
      setCloudStatusDetail('تعذر حفظ حسابات الإدارة في Firestore');
      return {
        ok: false,
        error: 'تعذر حفظ الحساب الإداري في قاعدة البيانات السحابية. حاول مرة أخرى.',
      };
    }
  };

  const handleToggleAdminUserStatus = async (
    userId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_admins')) {
      return { ok: false, error: 'لا تملك صلاحية إدارة حسابات الإدارة.' };
    }
    const prev = stateRef.current;
    const existingUsers = prev.adminUsers ?? [];
    const target = existingUsers.find((u) => u.id === userId);
    if (!target) {
      return { ok: false, error: 'الحساب الإداري غير موجود.' };
    }
    const nextActive = !target.isActive;
    const updatedUser: AdminUser = {
      ...target,
      isActive: nextActive,
      updatedAt: new Date().toISOString(),
    };
    const nextUsers = existingUsers.map((u) => (u.id === userId ? updatedUser : u));
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'ADMIN_USERS_UPDATED',
      `${nextActive ? 'تفعيل' : 'إيقاف'} الحساب الإداري: ${target.fullName} (${target.username}).`
    );

    try {
      await saveAdminUsersInCloud(nextUsers, prev.settings, prev.tieResolutions, log);
      setState((curr) => ({
        ...curr,
        adminUsers: nextUsers,
        auditLogs: [log, ...curr.auditLogs],
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'تعذر تحديث حالة الحساب في Firestore.' };
    }
  };

  const handleDeleteAdminUser = async (
    userId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'manage_admins')) {
      return { ok: false, error: 'لا تملك صلاحية إدارة حسابات الإدارة.' };
    }
    const prev = stateRef.current;
    const existingUsers = prev.adminUsers ?? [];
    const target = existingUsers.find((u) => u.id === userId);
    if (!target) {
      return { ok: false, error: 'الحساب الإداري غير موجود.' };
    }
    const nextUsers = existingUsers.filter((u) => u.id !== userId);
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'ADMIN_USERS_UPDATED',
      `حذف الحساب الإداري الإضافي: ${target.fullName} (${target.username}).`
    );

    try {
      await saveAdminUsersInCloud(nextUsers, prev.settings, prev.tieResolutions, log);
      setState((curr) => ({
        ...curr,
        adminUsers: nextUsers,
        auditLogs: [log, ...curr.auditLogs],
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'تعذر حذف الحساب من Firestore.' };
    }
  };

  const handleChangeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isMainAdminSession(adminSessionRef.current)) {
      return {
        ok: false,
        error: 'تغيير كلمة مرور المدير الرئيسي متاح للمدير الرئيسي فقط.',
      };
    }
    const verification = await verifyAdminPasswordFromFirestore(
      currentPassword,
      stateRef.current.settings.adminPassword
    );
    if (!verification.valid) {
      return {
        ok: false,
        error: 'كلمة المرور الحالية غير صحيحة.',
      };
    }

    const prev = stateRef.current;
    const log = makeLog(
      'admin',
      formatAdminActorName(adminSessionRef.current),
      'ADMIN_PASSWORD_CHANGED',
      'تم تغيير كلمة مرور لوحة الإدارة الرئيسية وتحديثها في قاعدة البيانات.'
    );

    try {
      const nextSettings = await changeAdminPasswordInCloud(
        prev.settings,
        prev.tieResolutions,
        prev.adminUsers ?? [],
        newPassword,
        log
      );
      setState((curr) => ({
        ...curr,
        settings: nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
      if (hasRememberedAdminSession() && adminSessionRef.current?.kind === 'main_admin') {
        savePersistentAdminSession(
          adminSessionRef.current,
          computeMainAdminSessionFingerprint(nextSettings.adminPassword),
          true
        );
      }
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return { ok: true };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر تحديث كلمة مرور الإدارة في Firestore'
      );
      return {
        ok: false,
        error: 'تعذر حفظ كلمة المرور الجديدة في قاعدة البيانات السحابية. تحقق من الاتصال وحاول مجدداً.',
      };
    }
  };

  const handleExecuteDangerReset = async (
    mode: DangerResetMode
  ): Promise<{ ok: boolean; message: string }> => {
    if (!hasAdminPermission(adminSessionRef.current, 'reset_system')) {
      return {
        ok: false,
        message: 'لا تملك صلاحية إعادة الضبط والمسح (المنطقة الخطرة).',
      };
    }
    const prev = stateRef.current;
    const timestamp = new Date().toISOString();
    const meta = DANGER_RESET_OPTIONS[mode];
    const log: AuditLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      actorRole: 'admin',
      actorName: formatAdminActorName(adminSessionRef.current),
      actionType: meta.actionType,
      summary: buildDangerResetAuditSummary(
        mode,
        prev.doctors.length,
        prev.specialties.length,
        timestamp
      ),
    };

    try {
      const cloudRes = await executeDangerResetInCloud(mode, prev.settings, log);
      setState((curr) => {
        const next = applyDangerResetToState(curr, mode, log);
        if (cloudRes.nextSettings) {
          next.settings = cloudRes.nextSettings;
        }
        return next;
      });
      setCloudStatus('connected');
      setCloudStatusDetail('متصل لحظياً بقاعدة بيانات Cloud Firestore');
      return {
        ok: true,
        message: meta.successMessage,
      };
    } catch (err) {
      setCloudStatus('disconnected');
      setCloudStatusDetail(
        err instanceof Error ? err.message : 'تعذر تنفيذ عملية المسح في Firestore'
      );
      return {
        ok: false,
        message:
          'تعذر تنفيذ عملية إعادة الضبط في قاعدة بيانات Cloud Firestore. تحقق من الاتصال وصلاحيات Firestore وحاول مجدداً.',
      };
    }
  };

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem('kirkuk_active_section', section);
      } catch {
        // Ignore storage errors
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenPrint={() => handleOpenPrint('by_gpa')}
        pendingConflictsCount={allocation.conflicts.length}
        cloudStatus={cloudStatus}
        cloudStatusDetail={cloudStatusDetail}
      />

      <SubmissionCountdownBanner
        settings={state.settings}
        onDeadlineReached={handleDeadlineAutoClose}
      />

      {activeSection !== 'admin' && (
        <TrialModePublicBanner isTrialMode={isTrialModeActive(state.settings)} />
      )}

      <main className="no-print flex-1">
        {activeSection === 'public' && (
          <PublicResultsView
            specialties={state.specialties}
            doctors={state.doctors}
            allocation={allocation}
            settings={state.settings}
            onGoToAdmin={() => handleNavigate('admin')}
            onGoToDoctorPortal={() => handleNavigate('doctor')}
            canViewDoctorPreferences={canViewDoctorPreferences}
            onInspectDoctor={(doc) => {
              if (canViewDoctorPreferences) {
                setInspectedDoctorId(doc.id);
              }
            }}
          />
        )}

        {activeSection === 'doctor' && (
          <DoctorPortalView
            doctors={state.doctors}
            specialties={state.specialties}
            allocation={allocation}
            settings={state.settings}
            loggedInDoctorId={loggedInDoctorId}
            doctorSessionNotice={doctorSessionNotice}
            previousDeviceLoginWarning={previousDeviceLoginWarning}
            onDismissPreviousDeviceWarning={() => setPreviousDeviceLoginWarning(null)}
            onClearDoctorSessionNotice={() => setDoctorSessionNotice(null)}
            onLoginDoctor={(id, rememberMe = true) => {
              setDoctorSessionNotice(null);
              setPreviousDeviceLoginWarning(null);
              const newSessionId = generateActiveSessionId();
              restoredTrackedSessionRef.current = `${id}:${newSessionId}`;
              const docObj = stateRef.current.doctors.find((d) => d.id === id);
              pendingSessionSyncRef.current = {
                doctorId: id,
                sessionId: newSessionId,
                previousRemoteSessionId: docObj?.activeSessionId ?? null,
              };
              if (docObj) {
                // Save to localStorage/sessionStorage FIRST before updating Firestore/state
                savePersistentDoctorSession(docObj, rememberMe, Date.now(), newSessionId);
                setState((curr) => ({
                  ...curr,
                  doctors: curr.doctors.map((d) =>
                    d.id === id ? { ...d, activeSessionId: newSessionId } : d
                  ),
                }));
              }
              setActiveDoctorSessionId(newSessionId);
              setLoggedInDoctorId(id);
              if (docObj) {
                void processDoctorDeviceTracking(id, 'login', newSessionId);
              }
            }}
            onLogoutDoctor={() => {
              setLoggedInDoctorId(null);
              setActiveDoctorSessionId(null);
              setPreviousDeviceLoginWarning(null);
              clearPersistentDoctorSession();
            }}
            onSavePreferences={handleSaveDoctorPreferences}
            onChangeDoctorPassword={handleChangeDoctorPassword}
          />
        )}

        {activeSection === 'admin' && (
          <AdminDashboardView
            state={state}
            allocation={allocation}
            adminSession={adminSession}
            adminSessionNotice={adminSessionNotice}
            onClearSessionNotice={() => setAdminSessionNotice(null)}
            onLoginMainAdmin={handleLoginMainAdmin}
            onLoginSubAdmin={handleLoginSubAdmin}
            onLogoutAdmin={() => {
              setAdminSession(null);
              clearPersistentAdminSession();
            }}
            onVerifyAdminPasswordForAction={handleVerifyAdminPasswordForAction}
            onSaveAdminUser={handleSaveAdminUser}
            onToggleAdminUserStatus={handleToggleAdminUserStatus}
            onDeleteAdminUser={handleDeleteAdminUser}
            onToggleSubmission={handleToggleSubmission}
            onToggleFinalized={handleToggleFinalized}
            onToggleShowTags={handleToggleShowTags}
            onResolveTie={handleResolveTie}
            onResetTieResolution={handleResetTieResolution}
            onUpdateSpecialtySeats={handleUpdateSpecialtySeats}
            onToggleSpecialtyTag={handleToggleSpecialtyTag}
            onAddSpecialty={handleAddSpecialty}
            onUpdateSpecialtyDetails={handleUpdateSpecialtyDetails}
            onStartTrialMode={handleStartTrialMode}
            onRevertTrialMode={handleRevertTrialMode}
            onApproveTrialMode={handleApproveTrialMode}
            onUpdateMinPreferences={handleUpdateMinPreferences}
            onUpdateSubmissionDeadline={handleUpdateSubmissionDeadline}
            onInspectDoctor={(doc) => {
              if (canViewDoctorPreferences) {
                setInspectedDoctorId(doc.id);
              }
            }}
            onGenerateAllPasswords={handleGenerateAllPasswords}
            onSaveDoctor={handleSaveDoctor}
            onSetDoctorActiveStatus={handleSetDoctorActiveStatus}
            onResetDoctorSessionAndDevices={handleResetDoctorSessionAndDevices}
            onDeleteDoctor={handleDeleteDoctor}
            onImportDoctorsList={handleImportDoctorsList}
            onRestoreFullState={handleRestoreFullState}
            onResetToDefaults={handleResetToDefaults}
            onOpenPrint={handleOpenPrint}
            onSeedCloudDatabase={handleSeedCloudDatabase}
            onSyncMissingDoctors={handleSyncMissingDoctors}
            onChangeAdminPassword={handleChangeAdminPassword}
            onExecuteDangerReset={handleExecuteDangerReset}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        دائرة صحة كركوك · نظام التوزيع الإلكتروني للاختصاصات الطبية
      </footer>

      <PrintableReportModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        specialties={state.specialties}
        doctors={state.doctors}
        allocation={allocation}
        settings={state.settings}
        initialSortMode={printSortMode}
      />

      {canViewDoctorPreferences && (
        <DoctorPreferencesModal
          doctor={inspectedDoctor}
          dynamicRank={
            inspectedDoctor
              ? activeDynamicRankByDoctorId.get(inspectedDoctor.id)
              : undefined
          }
          specialties={state.specialties}
          allocation={allocation}
          onClose={() => setInspectedDoctorId(null)}
        />
      )}
    </div>
  );
}
