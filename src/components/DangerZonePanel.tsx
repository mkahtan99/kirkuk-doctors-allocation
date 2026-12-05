import React, { useState } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  UserX,
} from 'lucide-react';
import { SystemState } from '../types/allocation';
import {
  DANGER_RESET_OPTIONS,
  DangerResetMode,
} from '../utils/dangerZone';
import { DangerResetModal } from './DangerResetModal';
import { getActiveDoctors } from '../utils/doctorStatus';

interface DangerZonePanelProps {
  state: SystemState;
  onVerifyAdminPassword: (enteredPassword: string) => Promise<boolean>;
  onExecuteDangerReset: (
    mode: DangerResetMode
  ) => Promise<{ ok: boolean; message: string }>;
  onNotice: (notice: { type: 'success' | 'error'; text: string }) => void;
}

export const DangerZonePanel: React.FC<DangerZonePanelProps> = ({
  state,
  onVerifyAdminPassword,
  onExecuteDangerReset,
  onNotice,
}) => {
  const [selectedMode, setSelectedMode] = useState<DangerResetMode | null>(null);

  const activeDoctors = getActiveDoctors(state.doctors);
  const submittedDoctorsCount = activeDoctors.filter(
    (d) => d.preferences.length > 0
  ).length;
  const savedTiesCount = Object.keys(state.tieResolutions).length;

  const handleConfirm = async (mode: DangerResetMode) => {
    const res = await onExecuteDangerReset(mode);
    onNotice({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
    return res;
  };

  return (
    <div className="space-y-6">
      {/* Warning Banner */}
      <section className="rounded-xl border border-red-300 bg-red-50/70 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border border-red-200 bg-white p-2 text-red-700 shrink-0">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-red-950">
              إعادة الضبط والمسح (منطقة خطرة)
            </h2>
            <p className="text-xs sm:text-sm text-red-900 leading-relaxed">
              تُستخدم هذه النافذة من قِبل الإدارة فقط لتصفير تقديمات دورة سابقة أو إعادة
              ضبط إعدادات المفاضلة عبر تحديث مستندات Firestore بأمان (دون حذف السجلات).
              تنعكس أي عملية مسح فوراً في النتائج الحية لدى جميع المستخدمين وتُوثّق
              تلقائياً في سجل العمليات.
            </p>
          </div>
        </div>

        {/* Current Live Counters */}
        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
          <div className="rounded-lg border border-red-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              الأطباء المكملون للترشيح حالياً
            </p>
            <p className="font-mono-tabular mt-1 text-base font-bold text-slate-900">
              {submittedDoctorsCount} / {activeDoctors.length}
            </p>
          </div>
          <div className="rounded-lg border border-red-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              قرارات حسم التعادل المحفوظة
            </p>
            <p className="font-mono-tabular mt-1 text-base font-bold text-slate-900">
              {savedTiesCount}
            </p>
          </div>
          <div className="rounded-lg border border-red-200 bg-white px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              حالة التقديم والاعتماد الحالية
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {state.settings.isFinalized
                ? 'معتمد نهائياً'
                : state.settings.submissionOpen
                  ? 'التقديم مفتوح (مسودة)'
                  : 'التقديم موقوف (مسودة)'}
            </p>
          </div>
        </div>
      </section>

      {/* Action Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Option 1 */}
        <section className="flex flex-col justify-between rounded-xl border border-red-200 bg-white p-5 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-red-800">
              <UserX className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {DANGER_RESET_OPTIONS.clear_preferences.title}
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {DANGER_RESET_OPTIONS.clear_preferences.description}
            </p>
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] font-medium text-slate-700 leading-relaxed">
              {DANGER_RESET_OPTIONS.clear_preferences.preservesNotice}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMode('clear_preferences')}
            className="w-full rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-900 transition-colors hover:bg-red-700 hover:text-white"
          >
            {DANGER_RESET_OPTIONS.clear_preferences.buttonLabel}
          </button>
        </section>

        {/* Option 2 */}
        <section className="flex flex-col justify-between rounded-xl border border-red-200 bg-white p-5 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-red-800">
              <SlidersHorizontal className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {DANGER_RESET_OPTIONS.reset_settings.title}
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {DANGER_RESET_OPTIONS.reset_settings.description}
            </p>
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] font-medium text-slate-700 leading-relaxed">
              {DANGER_RESET_OPTIONS.reset_settings.preservesNotice}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMode('reset_settings')}
            className="w-full rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-900 transition-colors hover:bg-red-700 hover:text-white"
          >
            {DANGER_RESET_OPTIONS.reset_settings.buttonLabel}
          </button>
        </section>

        {/* Option 3 */}
        <section className="flex flex-col justify-between rounded-xl border-2 border-red-300 bg-white p-5 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-red-700">
              <RotateCcw className="h-5 w-5 shrink-0" />
              <h3 className="font-display text-base font-bold text-red-950">
                {DANGER_RESET_OPTIONS.full_cycle_reset.title}
              </h3>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {DANGER_RESET_OPTIONS.full_cycle_reset.description}
            </p>
            <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] font-medium text-emerald-950 leading-relaxed">
              {DANGER_RESET_OPTIONS.full_cycle_reset.preservesNotice}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedMode('full_cycle_reset')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-red-800"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{DANGER_RESET_OPTIONS.full_cycle_reset.buttonLabel}</span>
          </button>
        </section>
      </div>

      <DangerResetModal
        mode={selectedMode}
        onClose={() => setSelectedMode(null)}
        onVerifyAdminPassword={onVerifyAdminPassword}
        onConfirmReset={handleConfirm}
      />
    </div>
  );
};
