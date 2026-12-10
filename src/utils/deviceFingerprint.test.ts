import test from 'node:test';
import assert from 'node:assert/strict';
import { DoctorDeviceInfo } from '../types/allocation';
import {
  computeHardwareSignature,
  describeDeviceFromUserAgent,
  generateActiveSessionId,
  getOrCreatePersistentDeviceId,
  isDifferentDeviceInfo,
  PERSISTENT_DEVICE_ID_KEY,
} from './deviceFingerprint';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test('describeDeviceFromUserAgent parses Windows/iPhone/Android browsers cleanly', () => {
  assert.equal(
    describeDeviceFromUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      1920,
      1080
    ),
    'Windows · Chrome (1920×1080)'
  );
  assert.equal(
    describeDeviceFromUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      390,
      844
    ),
    'iPhone (iOS) · Safari (390×844)'
  );
});

test('getOrCreatePersistentDeviceId persists and reuses ID in localStorage', async () => {
  const localStorage = createMockStorage();
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage,
  };

  const first = await getOrCreatePersistentDeviceId();
  assert.ok(first.startsWith('dev_'));
  assert.equal(localStorage.getItem(PERSISTENT_DEVICE_ID_KEY), first);

  const second = await getOrCreatePersistentDeviceId();
  assert.equal(second, first);
});

test('computeHardwareSignature and generateActiveSessionId produce stable/unique outputs', () => {
  const sig1 = computeHardwareSignature();
  const sig2 = computeHardwareSignature();
  assert.ok(sig1.startsWith('hw_'));
  assert.equal(sig1, sig2);

  const s1 = generateActiveSessionId();
  const s2 = generateActiveSessionId();
  assert.ok(s1.startsWith('sess_'));
  assert.notEqual(s1, s2);
});

test('isDifferentDeviceInfo detects when both persistentDeviceId and hardwareSignature differ', () => {
  const prev: DoctorDeviceInfo = {
    persistentDeviceId: 'dev_1',
    hardwareSignature: 'hw_1',
    deviceLabel: 'Windows · Chrome',
    browserSummary: 'Chrome',
    ipAddress: '1.2.3.4',
    loginAt: '2026-12-10T10:00:00.000Z',
  };
  assert.equal(isDifferentDeviceInfo(null, prev), false);
  assert.equal(isDifferentDeviceInfo(prev, { ...prev }), false);
  assert.equal(
    isDifferentDeviceInfo(prev, { ...prev, persistentDeviceId: 'dev_other' }),
    false
  );
  assert.equal(
    isDifferentDeviceInfo(prev, {
      ...prev,
      persistentDeviceId: 'dev_other',
      hardwareSignature: 'hw_other',
    }),
    true
  );
});
