import { Doctor } from '../types/allocation';

export type DoctorActiveFilter = 'active' | 'inactive' | 'all';

export const DOCTOR_DEACTIVATED_SESSION_NOTICE =
  'تم إلغاء تفعيل حسابك من قِبل الإدارة';

/**
 * Treats any doctor record without an explicit `isActive: false` as active,
 * ensuring full backward compatibility with existing Firestore documents.
 */
export function isDoctorActive(
  doctor: Pick<Doctor, 'isActive'> | null | undefined
): boolean {
  return Boolean(doctor) && doctor?.isActive !== false;
}

export function getActiveDoctors(doctors: Doctor[]): Doctor[] {
  return doctors.filter((doc) => isDoctorActive(doc));
}

export function getInactiveDoctors(doctors: Doctor[]): Doctor[] {
  return doctors.filter((doc) => !isDoctorActive(doc));
}

export function filterDoctorsByActiveState(
  doctors: Doctor[],
  filter: DoctorActiveFilter
): Doctor[] {
  if (filter === 'active') return getActiveDoctors(doctors);
  if (filter === 'inactive') return getInactiveDoctors(doctors);
  return doctors;
}

export function buildDoctorStatusAuditSummary(
  action: 'deactivate' | 'reactivate',
  doctor: Pick<Doctor, 'fullName' | 'gpa'>,
  reason?: string
): string {
  const cleanReason = (reason ?? '').trim();
  const gpaLabel = Number(doctor.gpa.toFixed(5));
  if (action === 'deactivate') {
    return cleanReason
      ? `إلغاء تفعيل حساب الطبيب: ${doctor.fullName} (المعدل ${gpaLabel}) واستبعاده من التوزيع والمفاضلة — السبب: ${cleanReason}.`
      : `إلغاء تفعيل حساب الطبيب: ${doctor.fullName} (المعدل ${gpaLabel}) واستبعاده من التوزيع والمفاضلة.`;
  }
  return `إعادة تفعيل حساب الطبيب: ${doctor.fullName} (المعدل ${gpaLabel}) وإرجاعه إلى قائمة النشطين والمفاضلة التلقائية.`;
}
