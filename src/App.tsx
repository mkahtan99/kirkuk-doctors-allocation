import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TopNav, AppSection } from './components/TopNav';
import { PublicResultsView } from './components/PublicResultsView';
import { DoctorPortalView } from './components/DoctorPortalView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PrintableReportModal } from './components/PrintableReportModal';
import { createInitialSystemState } from './data/seedData';
import { runGlobalAllocation } from './engine/allocator';
import { testFirestoreConnection } from './firebase';
import {
  batchUpdateDoctorsInCloud,
  changeAdminPasswordInCloud,
  deleteDoctorInCloud,
  executeDangerResetInCloud,
  replaceAllDoctorsInCloud,
  replaceFullStateInCloud,
  saveDoctorInCloud,
  saveDoctorPreferencesInCloud,
  SeedCloudResult,
  seedInitialDataToFirestore,
  subscribeToFirestoreState,
  SyncMissingDoctorsResult,
  syncMissingSeedDoctorsToFirestore,
  updateSpecialtyInCloud,
  updateSystemConfigInCloud,
  verifyAdminPasswordFromFirestore,
} from './services/firestoreService';
import {
  AuditActorRole,
  AuditLogEntry,
  Doctor,
  SpecialtyTag,
  SystemState,
} from './types/allocation';
import { generateUniquePassword } from './utils/importExport';
import {
  applyDangerResetToState,
  buildDangerResetAuditSummary,
  DANGER_RESET_OPTIONS,
  DangerResetMode,
} from './utils/dangerZone';
import { localPersistenceAdapter } from './utils/storage';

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

  const [activeSection, setActiveSection] = useState<AppSection>('public');
  const [loggedInDoctorId, setLoggedInDoctorId] = useState<string | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [isPrintOpen, setIsPrintOpen] = useState<boolean>(false);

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
      onSystemConfigSnapshot: (settings, tieResolutions) => {
        if (!isMounted) return;
        setState((prev) => ({ ...prev, settings, tieResolutions }));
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

  const handleSaveDoctorPreferences = (doctorId: string, preferences: string[]) => {
    const prev = stateRef.current;
    const targetDoc = prev.doctors.find((d) => d.id === doctorId);
    if (!targetDoc) return;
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

    syncWithCloud(saveDoctorPreferencesInCloud(updatedDoc, log));
  };

  const handleToggleSubmission = () => {
    const prev = stateRef.current;
    const nextOpen = !prev.settings.submissionOpen;
    const nextSettings = { ...prev.settings, submissionOpen: nextOpen };
    const log = makeLog(
      'admin',
      'المشرف العام',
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

    syncWithCloud(updateSystemConfigInCloud(nextSettings, prev.tieResolutions, log));
  };

  const handleToggleFinalized = () => {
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
      'المشرف العام',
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

    syncWithCloud(updateSystemConfigInCloud(nextSettings, prev.tieResolutions, log));
  };

  const handleToggleShowTags = () => {
    const prev = stateRef.current;
    const nextShow = !prev.settings.showTagsPublicly;
    const nextSettings = { ...prev.settings, showTagsPublicly: nextShow };
    const log = makeLog(
      'admin',
      'المشرف العام',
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

    syncWithCloud(updateSystemConfigInCloud(nextSettings, prev.tieResolutions, log));
  };

  const handleResolveTie = (conflictId: string, orderedDoctorIds: string[]) => {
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
      'المشرف العام',
      'TIE_RESOLVED',
      `حسم التعادل اليدوي لاختصاص ${specName} (معدل ${gpaKey}) بمنح الأولوية لـ ${winnerDoc?.fullName ?? orderedDoctorIds[0]}.`
    );

    setState((curr) => ({
      ...curr,
      tieResolutions: nextTieResolutions,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(updateSystemConfigInCloud(prev.settings, nextTieResolutions, log));
  };

  const handleResetTieResolution = (conflictId: string) => {
    const prev = stateRef.current;
    const nextTieResolutions = { ...prev.tieResolutions };
    delete nextTieResolutions[conflictId];
    const log = makeLog(
      'admin',
      'المشرف العام',
      'TIE_RESET',
      `إلغاء قرار كسر التعادل اليدوي (${conflictId}).`
    );

    setState((curr) => ({
      ...curr,
      tieResolutions: nextTieResolutions,
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(updateSystemConfigInCloud(prev.settings, nextTieResolutions, log));
  };

  const handleUpdateSpecialtySeats = (specId: string, seats: number) => {
    const prev = stateRef.current;
    const target = prev.specialties.find((s) => s.id === specId);
    if (!target || target.seats === seats) return;
    const updatedSpec = { ...target, seats };
    const log = makeLog(
      'admin',
      'المشرف العام',
      'SEATS_UPDATED',
      `تعديل مقاعد اختصاص ${target.name} من ${target.seats} إلى ${seats}.`
    );

    setState((curr) => ({
      ...curr,
      specialties: curr.specialties.map((s) => (s.id === specId ? updatedSpec : s)),
      auditLogs: [log, ...curr.auditLogs],
    }));

    syncWithCloud(updateSpecialtyInCloud(updatedSpec, log));
  };

  const handleToggleSpecialtyTag = (specId: string, tag: SpecialtyTag) => {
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
      'المشرف العام',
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

  const handleGenerateAllPasswords = () => {
    const prev = stateRef.current;
    const nextDoctors = prev.doctors.map((d, idx) => ({
      ...d,
      password: generateUniquePassword(d.seq + idx + 7),
    }));
    const log = makeLog(
      'admin',
      'المشرف العام',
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
    const log = makeLog(
      'admin',
      'المشرف العام',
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

  const handleDeleteDoctor = (doctorId: string) => {
    const prev = stateRef.current;
    const target = prev.doctors.find((d) => d.id === doctorId);
    const log = makeLog(
      'admin',
      'المشرف العام',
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
    }

    syncWithCloud(deleteDoctorInCloud(doctorId, log));
  };

  const handleImportDoctorsList = (doctors: Doctor[], sourceLabel: string) => {
    const prev = stateRef.current;
    const log = makeLog(
      'admin',
      'المشرف العام',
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

    syncWithCloud(replaceAllDoctorsInCloud(doctors, prev.settings, {}, log));
  };

  const handleRestoreFullState = (newState: SystemState) => {
    const log = makeLog(
      'admin',
      'المشرف العام',
      'DATA_IMPORTED',
      `استعادة نسخة احتياطية كاملة (${newState.doctors.length} طبيباً، ${newState.specialties.length} اختصاصاً).`
    );

    setState({
      ...newState,
      auditLogs: [log, ...newState.auditLogs],
    });
    setLoggedInDoctorId(null);

    syncWithCloud(replaceFullStateInCloud(newState, log));
  };

  const handleResetToDefaults = () => {
    const fresh = createInitialSystemState();
    const log = makeLog(
      'admin',
      'المشرف العام',
      'SYSTEM_RESET',
      'إعادة تعيين جميع بيانات النظام إلى الوضع الأساسي الافتراضي.'
    );

    setState({
      ...fresh,
      auditLogs: [log, ...fresh.auditLogs],
    });
    setLoggedInDoctorId(null);

    syncWithCloud(replaceFullStateInCloud(fresh, log));
  };

  const handleSeedCloudDatabase = async (): Promise<SeedCloudResult> => {
    try {
      const result = await seedInitialDataToFirestore({
        onlyIfCompletelyEmpty: false,
        actorName: 'المشرف العام',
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
    try {
      const result = await syncMissingSeedDoctorsToFirestore({
        actorRole: 'admin',
        actorName: 'المشرف العام',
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

  const handleVerifyAdminLogin = async (enteredPassword: string): Promise<boolean> => {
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
    return result.valid;
  };

  const handleChangeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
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
      'المشرف العام',
      'ADMIN_PASSWORD_CHANGED',
      'تم تغيير كلمة مرور لوحة الإدارة وتحديثها في قاعدة البيانات.'
    );

    try {
      const nextSettings = await changeAdminPasswordInCloud(
        prev.settings,
        prev.tieResolutions,
        newPassword,
        log
      );
      setState((curr) => ({
        ...curr,
        settings: nextSettings,
        auditLogs: [log, ...curr.auditLogs],
      }));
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
    const prev = stateRef.current;
    const timestamp = new Date().toISOString();
    const meta = DANGER_RESET_OPTIONS[mode];
    const log: AuditLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      actorRole: 'admin',
      actorName: 'المشرف العام',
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
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenPrint={() => setIsPrintOpen(true)}
        pendingConflictsCount={allocation.conflicts.length}
        cloudStatus={cloudStatus}
        cloudStatusDetail={cloudStatusDetail}
      />

      <main className="no-print flex-1">
        {activeSection === 'public' && (
          <PublicResultsView
            specialties={state.specialties}
            doctors={state.doctors}
            allocation={allocation}
            settings={state.settings}
            onGoToAdmin={() => handleNavigate('admin')}
          />
        )}

        {activeSection === 'doctor' && (
          <DoctorPortalView
            doctors={state.doctors}
            specialties={state.specialties}
            allocation={allocation}
            settings={state.settings}
            loggedInDoctorId={loggedInDoctorId}
            onLoginDoctor={(id) => setLoggedInDoctorId(id)}
            onLogoutDoctor={() => setLoggedInDoctorId(null)}
            onSavePreferences={handleSaveDoctorPreferences}
          />
        )}

        {activeSection === 'admin' && (
          <AdminDashboardView
            state={state}
            allocation={allocation}
            isAdminAuthenticated={isAdminAuthenticated}
            onVerifyAdminLogin={handleVerifyAdminLogin}
            onAuthenticateAdmin={() => setIsAdminAuthenticated(true)}
            onLogoutAdmin={() => setIsAdminAuthenticated(false)}
            onToggleSubmission={handleToggleSubmission}
            onToggleFinalized={handleToggleFinalized}
            onToggleShowTags={handleToggleShowTags}
            onResolveTie={handleResolveTie}
            onResetTieResolution={handleResetTieResolution}
            onUpdateSpecialtySeats={handleUpdateSpecialtySeats}
            onToggleSpecialtyTag={handleToggleSpecialtyTag}
            onGenerateAllPasswords={handleGenerateAllPasswords}
            onSaveDoctor={handleSaveDoctor}
            onDeleteDoctor={handleDeleteDoctor}
            onImportDoctorsList={handleImportDoctorsList}
            onRestoreFullState={handleRestoreFullState}
            onResetToDefaults={handleResetToDefaults}
            onOpenPrint={() => setIsPrintOpen(true)}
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
      />
    </div>
  );
}
