import test from 'node:test';
import assert from 'node:assert/strict';
import { Doctor, DoctorDeviceInfo } from '../types/allocation';
import { detectCrossDoctorIntruder, upsertKnownDevice } from './knownDevices';

const DEVICE_A: DoctorDeviceInfo = {
  persistentDeviceId: 'dev_A',
  hardwareSignature: 'hw_A',
  deviceName: undefined as unknown as string,
  deviceLabel: 'Windows · Chrome (1920×1080)',
  browserSummary: 'Chrome',
  ipAddress: '10.0.0.1',
  loginAt: '2026-12-10T10:00:00.000Z',
} as DoctorDeviceInfo;

const DEVICE_B: DoctorDeviceInfo = {
  persistentDeviceId: 'dev_B',
  hardwareSignature: 'hw_B',
  deviceLabel: 'iPhone (iOS) · Safari (390×844)',
  browserSummary: 'Safari',
  ipAddress: '10.0.0.2',
  loginAt: '2026-12-10T11:00:00.000Z',
};

function makeDoc(id: string, fullName: string, knownDevices = []): Doctor {
  return {
    id,
    seq: 1,
    fullName,
    gpa: 80,
    gender: 'ذكر',
    residence: 'كركوك',
    workplace: 'كركوك',
    notes: '',
    username: id,
    password: 'pw',
    preferences: [],
    knownDevices,
  };
}

test('upsertKnownDevice records first device without multi-device alert, then flags second distinct device', () => {
  const first = upsertKnownDevice(undefined, DEVICE_A, '2026-12-10T10:00:00.000Z');
  assert.equal(first.nextKnownDevices.length, 1);
  assert.equal(first.isNewDeviceForDoctor, false);

  // Same device again -> updates lastSeenAt, no new device alert
  const sameAgain = upsertKnownDevice(
    first.nextKnownDevices,
    DEVICE_A,
    '2026-12-10T10:30:00.000Z'
  );
  assert.equal(sameAgain.nextKnownDevices.length, 1);
  assert.equal(sameAgain.isNewDeviceForDoctor, false);
  assert.equal(sameAgain.nextKnownDevices[0].lastSeenAt, '2026-12-10T10:30:00.000Z');

  // Second distinct device -> flags multi-device
  const second = upsertKnownDevice(
    sameAgain.nextKnownDevices,
    DEVICE_B,
    '2026-12-10T11:00:00.000Z'
  );
  assert.equal(second.nextKnownDevices.length, 2);
  assert.equal(second.isNewDeviceForDoctor, true);
  assert.equal(second.previousDeviceName, 'Windows · Chrome (1920×1080)');
});

test('detectCrossDoctorIntruder detects confirmed deviceId match and probable hardware match across doctors', () => {
  const doc1 = makeDoc('doc_1', 'د. علي');
  const first = upsertKnownDevice(undefined, DEVICE_A, '2026-12-10T10:00:00.000Z');
  doc1.knownDevices = first.nextKnownDevices;

  const doc2 = makeDoc('doc_2', 'د. سارة');

  // Exact deviceId match
  const confirmed = detectCrossDoctorIntruder('doc_2', [doc1, doc2], DEVICE_A);
  assert.ok(confirmed);
  assert.equal(confirmed.suspectedDoctor.id, 'doc_1');
  assert.equal(confirmed.matchLevel, 'confirmed_device_id');

  // Incognito: new persistentDeviceId but same hardwareSignature
  const incognitoDeviceA: DoctorDeviceInfo = {
    ...DEVICE_A,
    persistentDeviceId: 'dev_incognito_999',
  };
  const probable = detectCrossDoctorIntruder('doc_2', [doc1, doc2], incognitoDeviceA);
  assert.ok(probable);
  assert.equal(probable.suspectedDoctor.id, 'doc_1');
  assert.equal(probable.matchLevel, 'probable_hardware_ip');

  // Different device -> no intruder
  const clean = detectCrossDoctorIntruder('doc_2', [doc1, doc2], DEVICE_B);
  assert.equal(clean, null);
});
