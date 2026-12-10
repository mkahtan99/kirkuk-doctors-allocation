import {
  Doctor,
  DoctorDeviceInfo,
  KnownDeviceRecord,
} from '../types/allocation';

export interface UpsertKnownDeviceResult {
  nextKnownDevices: KnownDeviceRecord[];
  isNewDeviceForDoctor: boolean;
  previousDeviceName: string | null;
}

/**
 * Adds or updates the current device in a doctor's `knownDevices` list.
 * Matches by either `deviceId` (persistentDeviceId) or `hardwareSignature`.
 */
export function upsertKnownDevice(
  existing: readonly KnownDeviceRecord[] | undefined,
  current: DoctorDeviceInfo,
  nowIso: string = current.loginAt || new Date().toISOString()
): UpsertKnownDeviceResult {
  const list = Array.isArray(existing) ? existing.map((d) => ({ ...d })) : [];
  const matchIdx = list.findIndex(
    (d) =>
      d.deviceId === current.persistentDeviceId ||
      d.hardwareSignature === current.hardwareSignature
  );

  if (matchIdx >= 0) {
    const prev = list[matchIdx];
    list[matchIdx] = {
      ...prev,
      deviceId: current.persistentDeviceId || prev.deviceId,
      hardwareSignature: current.hardwareSignature || prev.hardwareSignature,
      deviceName: current.deviceLabel || prev.deviceName,
      ipAddress: current.ipAddress ?? prev.ipAddress ?? null,
      lastSeenAt: nowIso,
    };
    return {
      nextKnownDevices: list,
      isNewDeviceForDoctor: false,
      previousDeviceName: null,
    };
  }

  const previousDeviceName =
    list.length > 0 ? list[list.length - 1].deviceName : null;

  list.push({
    deviceId: current.persistentDeviceId,
    hardwareSignature: current.hardwareSignature,
    deviceName: current.deviceLabel,
    ipAddress: current.ipAddress ?? null,
    firstSeenAt: nowIso,
    lastSeenAt: nowIso,
  });

  return {
    nextKnownDevices: list,
    isNewDeviceForDoctor: previousDeviceName !== null,
    previousDeviceName,
  };
}

export interface CrossDoctorIntruderMatch {
  suspectedDoctor: Doctor;
  matchLevel: 'confirmed_device_id' | 'probable_hardware_ip';
  matchLabel: string;
}

/**
 * Scans all other doctors' `knownDevices` (and fallback `lastDeviceInfo`)
 * to detect if the current device was previously used by another doctor.
 */
export function detectCrossDoctorIntruder(
  currentDoctorId: string,
  allDoctors: readonly Doctor[],
  current: DoctorDeviceInfo
): CrossDoctorIntruderMatch | null {
  // Priority 1: Exact persistentDeviceId match
  for (const other of allDoctors) {
    if (other.id === currentDoctorId) continue;
    const known = other.knownDevices ?? [];
    const matchedId = known.some((d) => d.deviceId === current.persistentDeviceId);
    const matchedLastId =
      other.lastDeviceInfo?.persistentDeviceId === current.persistentDeviceId;
    if (matchedId || matchedLastId) {
      return {
        suspectedDoctor: other,
        matchLevel: 'confirmed_device_id',
        matchLabel: 'تطابق مؤكد عبر معرّف الجهاز',
      };
    }
  }

  // Priority 2: Hardware signature match (survives incognito / cleared storage)
  for (const other of allDoctors) {
    if (other.id === currentDoctorId) continue;
    const known = other.knownDevices ?? [];
    const matchedHw = known.some(
      (d) => d.hardwareSignature === current.hardwareSignature
    );
    const matchedLastHw =
      other.lastDeviceInfo?.hardwareSignature === current.hardwareSignature;
    if (matchedHw || matchedLastHw) {
      return {
        suspectedDoctor: other,
        matchLevel: 'probable_hardware_ip',
        matchLabel: 'تطابق محتمل عبر البصمة العتادية والـ IP',
      };
    }
  }

  return null;
}
