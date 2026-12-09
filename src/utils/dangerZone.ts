import {
  AuditLogEntry,
  Doctor,
  SystemSettings,
  SystemState,
} from '../types/allocation';
import { DEFAULT_ADMIN_PASSWORD } from './adminAuth';

export const CONFIRM_WIPE_PHRASE = 'تأكيد المسح';

export type DangerResetMode =
  | 'clear_preferences'
  | 'reset_settings'
  | 'full_cycle_reset';

export interface DangerResetOptionMeta {
  mode: DangerResetMode;
  title: string;
  buttonLabel: string;
  description: string;
  preservesNotice: string;
  actionType: Extract<
    AuditLogEntry['actionType'],
    'PREFERENCES_CLEARED' | 'SETTINGS_RESET' | 'FULL_CYCLE_RESET'
  >;
  successMessage: string;
}

export const DANGER_RESET_OPTIONS: Record<DangerResetMode, DangerResetOptionMeta> = {
  clear_preferences: {
    mode: 'clear_preferences',
    title: 'مسح جميع تقديمات ورغبات الأطباء فقط',
    buttonLabel: 'مسح جميع تقديمات ورغبات الأطباء فقط',
    description:
      'يقوم بتصفير قوائم الرغبات لجميع الأطباء الـ 143 وإعادتهم إلى حالة (لم يقدّم بعد) في قاعدة البيانات.',
    preservesNotice:
      'يحافظ بالكامل على أسماء الأطباء الـ 143 ومعدلاتهم التراكمية وكلمات مرورهم وجدول الاختصاصات الـ 32 وكلمة مرور الإدارة.',
    actionType: 'PREFERENCES_CLEARED',
    successMessage:
      'تم مسح جميع تقديمات ورغبات الأطباء وإعادتهم إلى حالة (لم يقدّم بعد) مع الحفاظ على بيانات الأطباء وكلمات المرور، وتم تحديث النتائج الحية.',
  },
  reset_settings: {
    mode: 'reset_settings',
    title: 'إعادة ضبط إعدادات النظام والمفاضلة',
    buttonLabel: 'إعادة ضبط إعدادات النظام والمفاضلة',
    description:
      'يقوم بإلغاء جميع قرارات حسم التعادل المحفوظة، وإلغاء الاعتماد النهائي للنتائج، وإعادة فتح نافذة التقديم.',
    preservesNotice:
      'يحافظ بالكامل على كلمة مرور الإدارة المحفوظة، ورغبات الأطباء المسجلة، وقائمة الـ 143 طبيباً والـ 32 اختصاصاً.',
    actionType: 'SETTINGS_RESET',
    successMessage:
      'تمت إعادة ضبط إعدادات النظام وحسم التعادل وفتح نافذة التقديم مع الحفاظ على كلمة مرور الإدارة، وتم تحديث النتائج الحية.',
  },
  full_cycle_reset: {
    mode: 'full_cycle_reset',
    title: 'مسح شامل (التقديمات + إعدادات المفاضلة معاً)',
    buttonLabel: 'مسح شامل (التقديمات + إعدادات المفاضلة معاً)',
    description:
      'ينفذ الخيارين معاً لبدء دورة مفاضلة جديدة نظيفة تماماً (تصفير رغبات الأطباء + تصفير التعادلات وإلغاء الاعتماد + فتح التقديم).',
    preservesNotice:
      'يحافظ بالكامل على أسماء الأطباء الـ 143 ومعدلاتهم وكلمات مرورهم، وعلى الـ 32 اختصاصاً ومقاعدها، وعلى كلمة مرور الإدارة المحفوظة.',
    actionType: 'FULL_CYCLE_RESET',
    successMessage:
      'تم تنفيذ المسح الشامل لبدء دورة مفاضلة جديدة نظيفة مع الحفاظ على الأطباء والاختصاصات وكلمة مرور الإدارة، وتم تحديث النتائج الحية للجميع.',
  },
};

export function isConfirmPhraseMatch(input: string): boolean {
  return input.trim().replace(/\s+/g, ' ') === CONFIRM_WIPE_PHRASE;
}

export function clearDoctorsPreferencesOnly(doctors: Doctor[]): Doctor[] {
  return doctors.map((doc) => ({
    ...doc,
    preferences: [],
  }));
}

export function resetAllocationSettingsPreservingPassword(
  currentSettings: SystemSettings
): SystemSettings {
  const preservedPassword =
    currentSettings.adminPassword && currentSettings.adminPassword.trim().length > 0
      ? currentSettings.adminPassword.trim()
      : DEFAULT_ADMIN_PASSWORD;

  return {
    ...currentSettings,
    submissionOpen: true,
    isFinalized: false,
    finalizedAt: null,
    submissionDeadline: null,
    adminPassword: preservedPassword,
  };
}

export function buildDangerResetAuditSummary(
  mode: DangerResetMode,
  doctorCount: number,
  specialtyCount: number,
  timestampIso: string
): string {
  const formattedTime = new Date(timestampIso).toLocaleString('ar-IQ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (mode === 'clear_preferences') {
    return `منطقة خطرة — مسح جميع تقديمات ورغبات الأطباء فقط (${doctorCount} طبيباً) وإعادتهم لحالة لم يقدّم بعد مع بقاء الأسماء والمعدلات وكلمات المرور كما هي (${formattedTime}).`;
  }
  if (mode === 'reset_settings') {
    return `منطقة خطرة — إعادة ضبط إعدادات النظام والمفاضلة: تصفير قرارات التعادل، إلغاء الاعتماد النهائي، وفتح التقديم مع الحفاظ على كلمة مرور الإدارة (${formattedTime}).`;
  }
  return `منطقة خطرة — مسح شامل لدورة المفاضلة: تصفير رغبات ${doctorCount} طبيباً وإعادة ضبط التعادلات والإعدادات مع الحفاظ على الأطباء والـ ${specialtyCount} اختصاصاً وكلمة مرور الإدارة (${formattedTime}).`;
}

export function applyDangerResetToState(
  state: SystemState,
  mode: DangerResetMode,
  log: AuditLogEntry
): SystemState {
  const nextDoctors =
    mode === 'clear_preferences' || mode === 'full_cycle_reset'
      ? clearDoctorsPreferencesOnly(state.doctors)
      : state.doctors;

  const nextSettings =
    mode === 'reset_settings' || mode === 'full_cycle_reset'
      ? resetAllocationSettingsPreservingPassword(state.settings)
      : state.settings;

  const nextTieResolutions =
    mode === 'reset_settings' || mode === 'full_cycle_reset'
      ? {}
      : state.tieResolutions;

  return {
    ...state,
    doctors: nextDoctors,
    settings: nextSettings,
    tieResolutions: nextTieResolutions,
    auditLogs: [log, ...state.auditLogs],
  };
}
