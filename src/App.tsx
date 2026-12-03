import React, { useEffect, useMemo, useState } from 'react';
import { TopNav, AppSection } from './components/TopNav';
import { PublicResultsView } from './components/PublicResultsView';
import { DoctorPortalView } from './components/DoctorPortalView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PrintableReportModal } from './components/PrintableReportModal';
import { createInitialSystemState } from './data/seedData';
import { runGlobalAllocation } from './engine/allocator';
import {
  AuditActorRole,
  AuditLogEntry,
  Doctor,
  SpecialtyTag,
  SystemState,
} from './types/allocation';
import { generateUniquePassword } from './utils/importExport';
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
  const [activeSection, setActiveSection] = useState<AppSection>('public');
  const [loggedInDoctorId, setLoggedInDoctorId] = useState<string | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [isPrintOpen, setIsPrintOpen] = useState<boolean>(false);

  // Persist to LocalStorage whenever state changes
  useEffect(() => {
    localPersistenceAdapter.saveState(state);
  }, [state]);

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
    setState((prev) => {
      const targetDoc = prev.doctors.find((d) => d.id === doctorId);
      if (!targetDoc) return prev;
      const specNames = new Map(prev.specialties.map((s) => [s.id, s.name]));
      const topChoices = preferences
        .slice(0, 3)
        .map((id) => specNames.get(id) ?? id)
        .join('، ');
      return {
        ...prev,
        doctors: prev.doctors.map((d) =>
          d.id === doctorId ? { ...d, preferences: [...preferences] } : d
        ),
        auditLogs: [
          makeLog(
            'doctor',
            targetDoc.fullName,
            'PREFERENCES_UPDATED',
            `قام الطبيب بتحديث قائمة رغباته (${preferences.length} رغبة — الأوائل: ${topChoices || 'فارغة'}).`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleToggleSubmission = () => {
    setState((prev) => {
      const nextOpen = !prev.settings.submissionOpen;
      return {
        ...prev,
        settings: { ...prev.settings, submissionOpen: nextOpen },
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'SUBMISSION_TOGGLED',
            nextOpen
              ? 'فتح نافذة تعديل الرغبات للأطباء.'
              : 'إغلاق نافذة تعديل الرغبات للأطباء.'
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleToggleFinalized = () => {
    setState((prev) => {
      const nextFinalized = !prev.settings.isFinalized;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          isFinalized: nextFinalized,
          submissionOpen: nextFinalized ? false : prev.settings.submissionOpen,
          finalizedAt: nextFinalized ? new Date().toISOString() : null,
        },
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'FINALIZED_TOGGLED',
            nextFinalized
              ? 'الاعتماد النهائي لنتائج التوزيع الإلكتروني وإيقاف التعديلات.'
              : 'إلغاء الاعتماد النهائي وإعادة النتائج إلى وضع المسودة الحية.'
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleToggleShowTags = () => {
    setState((prev) => {
      const nextShow = !prev.settings.showTagsPublicly;
      return {
        ...prev,
        settings: { ...prev.settings, showTagsPublicly: nextShow },
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'TAGS_UPDATED',
            nextShow
              ? 'إظهار وسوم الاختصاصات في الواجهة العامة.'
              : 'إخفاء وسوم الاختصاصات في الواجهة العامة.'
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleResolveTie = (conflictId: string, orderedDoctorIds: string[]) => {
    setState((prev) => {
      const [gpaKey, specId] = conflictId.split('__');
      const specName =
        prev.specialties.find((s) => s.id === specId)?.name ?? specId;
      const winnerDoc = prev.doctors.find((d) => d.id === orderedDoctorIds[0]);
      return {
        ...prev,
        tieResolutions: {
          ...prev.tieResolutions,
          [conflictId]: orderedDoctorIds,
        },
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'TIE_RESOLVED',
            `حسم التعادل اليدوي لاختصاص ${specName} (معدل ${gpaKey}) بمنح الأولوية لـ ${winnerDoc?.fullName ?? orderedDoctorIds[0]}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleResetTieResolution = (conflictId: string) => {
    setState((prev) => {
      const next = { ...prev.tieResolutions };
      delete next[conflictId];
      return {
        ...prev,
        tieResolutions: next,
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'TIE_RESET',
            `إلغاء قرار كسر التعادل اليدوي (${conflictId}).`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleUpdateSpecialtySeats = (specId: string, seats: number) => {
    setState((prev) => {
      const target = prev.specialties.find((s) => s.id === specId);
      if (!target || target.seats === seats) return prev;
      return {
        ...prev,
        specialties: prev.specialties.map((s) =>
          s.id === specId ? { ...s, seats } : s
        ),
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'SEATS_UPDATED',
            `تعديل مقاعد اختصاص ${target.name} من ${target.seats} إلى ${seats}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleToggleSpecialtyTag = (specId: string, tag: SpecialtyTag) => {
    setState((prev) => {
      const target = prev.specialties.find((s) => s.id === specId);
      if (!target) return prev;
      const exists = target.tags.includes(tag);
      const nextTags = exists
        ? target.tags.filter((t) => t !== tag)
        : [...target.tags, tag];
      return {
        ...prev,
        specialties: prev.specialties.map((s) =>
          s.id === specId ? { ...s, tags: nextTags } : s
        ),
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'TAGS_UPDATED',
            `${exists ? 'إزالة' : 'إضافة'} وسم (${tag}) لاختصاص ${target.name}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleGenerateAllPasswords = () => {
    setState((prev) => ({
      ...prev,
      doctors: prev.doctors.map((d, idx) => ({
        ...d,
        password: generateUniquePassword(d.seq + idx + 7),
      })),
      auditLogs: [
        makeLog(
          'admin',
          'المشرف العام',
          'PASSWORDS_GENERATED',
          `توليد كلمات مرور فردية جديدة لجميع الأطباء (${prev.doctors.length} طبيباً).`
        ),
        ...prev.auditLogs,
      ],
    }));
  };

  const handleSaveDoctor = (doctor: Doctor, isNew: boolean) => {
    setState((prev) => {
      const nextDoctors = isNew
        ? [...prev.doctors, doctor]
        : prev.doctors.map((d) => (d.id === doctor.id ? doctor : d));
      return {
        ...prev,
        doctors: nextDoctors,
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'DOCTOR_SAVED',
            `${isNew ? 'إضافة طبيب جديد' : 'تعديل بيانات الطبيب'}: ${doctor.fullName} (المعدل ${Number(doctor.gpa.toFixed(5))}).`
          ),
          ...prev.auditLogs,
        ],
      };
    });
  };

  const handleDeleteDoctor = (doctorId: string) => {
    setState((prev) => {
      const target = prev.doctors.find((d) => d.id === doctorId);
      return {
        ...prev,
        doctors: prev.doctors.filter((d) => d.id !== doctorId),
        auditLogs: [
          makeLog(
            'admin',
            'المشرف العام',
            'DOCTOR_SAVED',
            `حذف سجل الطبيب: ${target?.fullName ?? doctorId}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    if (loggedInDoctorId === doctorId) {
      setLoggedInDoctorId(null);
    }
  };

  const handleImportDoctorsList = (doctors: Doctor[], sourceLabel: string) => {
    setState((prev) => ({
      ...prev,
      doctors,
      tieResolutions: {},
      auditLogs: [
        makeLog(
          'admin',
          'المشرف العام',
          'DATA_IMPORTED',
          `استيراد ${doctors.length} طبيباً من ${sourceLabel} وإعادة تشغيل التوزيع العام.`
        ),
        ...prev.auditLogs,
      ],
    }));
    setLoggedInDoctorId(null);
  };

  const handleRestoreFullState = (newState: SystemState) => {
    setState({
      ...newState,
      auditLogs: [
        makeLog(
          'admin',
          'المشرف العام',
          'DATA_IMPORTED',
          `استعادة نسخة احتياطية كاملة (${newState.doctors.length} طبيباً، ${newState.specialties.length} اختصاصاً).`
        ),
        ...newState.auditLogs,
      ],
    });
    setLoggedInDoctorId(null);
  };

  const handleResetToDefaults = () => {
    const fresh = createInitialSystemState();
    setState({
      ...fresh,
      auditLogs: [
        makeLog(
          'admin',
          'المشرف العام',
          'SYSTEM_RESET',
          'إعادة تعيين جميع بيانات النظام إلى الوضع الأساسي الافتراضي.'
        ),
        ...fresh.auditLogs,
      ],
    });
    setLoggedInDoctorId(null);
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
