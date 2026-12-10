export type SpecialtyTag = 'MAJOR' | 'MINOR' | 'حافز' | 'شحيح' | 'محفظة';

export const ALL_SPECIALTY_TAGS: SpecialtyTag[] = [
  'MAJOR',
  'MINOR',
  'حافز',
  'شحيح',
  'محفظة',
];

export interface Specialty {
  id: string;
  order: number;
  name: string;
  seats: number;
  tags: SpecialtyTag[];
}

export type DoctorGender = 'ذكر' | 'أنثى';

export interface DoctorDeviceInfo {
  persistentDeviceId: string;
  hardwareSignature: string;
  deviceLabel: string;
  browserSummary: string;
  ipAddress: string | null;
  loginAt: string;
}

export interface KnownDeviceRecord {
  deviceId: string;
  hardwareSignature: string;
  deviceName: string;
  ipAddress: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface Doctor {
  id: string;
  seq: number;
  fullName: string;
  gpa: number;
  gender: DoctorGender;
  residence: string;
  workplace: string;
  notes: string;
  username: string;
  password: string;
  preferences: string[]; // ordered array of specialty IDs
  isActive?: boolean; // defaults to true when omitted for backward compatibility
  deactivatedAt?: string | null;
  deactivatedReason?: string;
  activeSessionId?: string | null;
  lastDeviceInfo?: DoctorDeviceInfo | null;
  knownDevices?: KnownDeviceRecord[];
}

export interface TieConflict {
  id: string;
  gpa: number;
  specialtyId: string;
  specialtyName: string;
  availableSeats: number;
  tiedDoctorIds: string[];
}

export type DoctorAllocationStatus = 'accepted' | 'waitlist' | 'tie_pending';

export interface DoctorAllocation {
  doctorId: string;
  status: DoctorAllocationStatus;
  specialtyId: string | null;
  specialtyName: string | null;
  matchedChoiceRank: number | null; // 1-indexed rank in doctor's preferences
  tieConflictId?: string;
}

export interface AllocationResult {
  byDoctorId: Record<string, DoctorAllocation>;
  bySpecialtyId: Record<string, string[]>;
  waitlistDoctorIds: string[];
  tiePendingDoctorIds: string[];
  conflicts: TieConflict[];
  remainingSeatsBySpecialty: Record<string, number>;
  heldSeatsBySpecialty: Record<string, number>;
  totalSeats: number;
  filledSeats: number;
  heldSeats: number;
}

export type AuditActorRole = 'admin' | 'doctor' | 'system';

export interface IntruderAlertMetadata {
  alertKind?: 'intruder' | 'multi_device';
  affectedDoctorId: string;
  affectedDoctorName: string;
  suspectedDoctorId: string;
  suspectedDoctorName: string;
  matchLevel: 'confirmed_device_id' | 'probable_hardware_ip' | 'multi_device';
  matchLabel: string;
  deviceLabel: string;
  previousDeviceName?: string;
  newDeviceName?: string;
  ipAddress: string | null;
  persistentDeviceId: string;
  hardwareSignature: string;
  detectedAt: string;
  eventSource: 'login' | 'session_restore' | 'preferences_updated';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: AuditActorRole;
  actorName: string;
  actionType:
    | 'PREFERENCES_UPDATED'
    | 'SEATS_UPDATED'
    | 'TAGS_UPDATED'
    | 'SPECIALTY_ADDED'
    | 'SPECIALTY_UPDATED'
    | 'TIE_RESOLVED'
    | 'TIE_RESET'
    | 'SUBMISSION_TOGGLED'
    | 'FINALIZED_TOGGLED'
    | 'PASSWORDS_GENERATED'
    | 'ADMIN_PASSWORD_CHANGED'
    | 'DOCTOR_PASSWORD_CHANGED'
    | 'ADMIN_USERS_UPDATED'
    | 'DOCTOR_SAVED'
    | 'DOCTOR_DEACTIVATED'
    | 'DOCTOR_REACTIVATED'
    | 'TRIAL_MODE_STARTED'
    | 'TRIAL_MODE_REVERTED'
    | 'TRIAL_MODE_APPROVED'
    | 'MIN_PREFERENCES_UPDATED'
    | 'SUBMISSION_DEADLINE_UPDATED'
    | 'SUBMISSION_AUTO_CLOSED'
    | 'DOCTOR_LOGIN'
    | 'MULTI_DEVICE_ALERT'
    | 'INTRUDER_ALERT'
    | 'DATA_IMPORTED'
    | 'DATA_EXPORTED'
    | 'SYSTEM_RESET'
    | 'PREFERENCES_CLEARED'
    | 'SETTINGS_RESET'
    | 'FULL_CYCLE_RESET';
  summary: string;
  metadata?: IntruderAlertMetadata;
}

export interface DeviceProfileDoctorRef {
  doctorId: string;
  doctorName: string;
  lastUsedAt: string;
  ipAddress: string | null;
}

export interface DeviceProfileRecord {
  id: string;
  kind: 'persistent' | 'hardware';
  persistentDeviceId?: string;
  hardwareSignature: string;
  deviceLabel: string;
  lastIpAddress: string | null;
  lastUsedAt: string;
  doctorIds: string[];
  doctors: DeviceProfileDoctorRef[];
}

export type AdminPermission =
  | 'view_only'
  | 'manage_seats'
  | 'manage_doctors'
  | 'resolve_ties'
  | 'approve_results'
  | 'view_audit_logs'
  | 'edit_min_preferences'
  | 'view_doctor_preferences'
  | 'reset_system'
  | 'manage_admins';

export interface AdminUser {
  id: string;
  fullName: string;
  roleTitle: string;
  username: string;
  password: string;
  isActive: boolean;
  permissions: AdminPermission[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminSession {
  kind: 'main_admin' | 'sub_admin';
  adminUserId: string;
  username: string;
  displayName: string;
  roleTitle: string;
  permissions: AdminPermission[];
}

export interface SystemSettings {
  submissionOpen: boolean;
  isFinalized: boolean;
  showTagsPublicly: boolean;
  adminPassword: string;
  finalizedAt: string | null;
  minPreferences?: number;
  isTrialMode?: boolean;
  trialSeatsBackup?: Record<string, number> | null;
  trialStartedAt?: string | null;
  trialStartedBy?: string | null;
  submissionDeadline?: string | null;
}

export interface SystemState {
  specialties: Specialty[];
  doctors: Doctor[];
  // Keyed by TieConflict.id (`${gpa.toFixed(4)}__${specialtyId}`), value is ordered doctor IDs (highest priority first)
  tieResolutions: Record<string, string[]>;
  settings: SystemSettings;
  adminUsers: AdminUser[];
  auditLogs: AuditLogEntry[];
}
