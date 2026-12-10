import { DoctorDeviceInfo } from '../types/allocation';
import { computeSessionFingerprint } from './persistentSession';

export const PERSISTENT_DEVICE_ID_KEY = 'kirkuk_persistent_device_id_v1';
const IDB_NAME = 'kirkuk_device_identity_db';
const IDB_STORE = 'device_meta';
const IDB_KEY = 'persistent_device_id';

export const SINGLE_SESSION_KICKOUT_NOTICE =
  'تم تسجيل الدخول إلى حسابك من جهاز آخر، تم إنهاء هذه الجلسة لحماية حسابك';

function generateRandomHex(length = 12): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(Math.ceil(length / 2));
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, length);
  }
  return Math.random().toString(16).slice(2, 2 + length).padEnd(length, '0');
}

export function generateActiveSessionId(): string {
  return `sess_${Date.now()}_${generateRandomHex(8)}`;
}

function readLocalDeviceId(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const val = window.localStorage.getItem(PERSISTENT_DEVICE_ID_KEY);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeLocalDeviceId(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PERSISTENT_DEVICE_ID_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

function openDeviceIdDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readDeviceIdFromIndexedDB(): Promise<string | null> {
  const db = await openDeviceIdDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(typeof val === 'string' && val.trim().length > 0 ? val.trim() : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeDeviceIdToIndexedDB(id: string): Promise<void> {
  const db = await openDeviceIdDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(id, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Generates or restores a persistent device ID synchronized across BOTH localStorage and IndexedDB.
 */
export async function getOrCreatePersistentDeviceId(): Promise<string> {
  const fromLocal = readLocalDeviceId();
  const fromIdb = await readDeviceIdFromIndexedDB();

  const resolved = fromLocal || fromIdb || `dev_${Date.now()}_${generateRandomHex(10)}`;
  if (fromLocal !== resolved) {
    writeLocalDeviceId(resolved);
  }
  if (fromIdb !== resolved) {
    await writeDeviceIdToIndexedDB(resolved);
  }
  return resolved;
}

function getCanvasAndWebGLFingerprint(): { canvasHash: string; webglInfo: string } {
  if (typeof document === 'undefined') {
    return { canvasHash: 'ssr', webglInfo: 'ssr' };
  }
  let canvasHash = 'no_canvas';
  let webglInfo = 'no_webgl';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(10, 8, 120, 30);
      ctx.fillStyle = '#1e293b';
      ctx.fillText('Kirkuk-Health-ID-2026', 14, 14);
      canvasHash = computeSessionFingerprint([canvas.toDataURL()]);
    }
  } catch {
    canvasHash = 'canvas_err';
  }

  try {
    const glCanvas = document.createElement('canvas');
    const gl =
      (glCanvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (glCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = dbg
        ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? '')
        : String(gl.getParameter(gl.VENDOR) ?? '');
      const renderer = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
        : String(gl.getParameter(gl.RENDERER) ?? '');
      webglInfo = `${vendor}|${renderer}`;
    }
  } catch {
    webglInfo = 'webgl_err';
  }

  return { canvasHash, webglInfo };
}

export function describeDeviceFromUserAgent(
  ua: string,
  screenWidth = 0,
  screenHeight = 0
): string {
  const lower = ua.toLowerCase();
  let os = 'جهاز غير معروف';
  if (lower.includes('iphone')) os = 'iPhone (iOS)';
  else if (lower.includes('ipad')) os = 'iPad (iPadOS)';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('mac os') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';

  let browser = 'متصفح';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') || lower.includes('crios/')) browser = 'Chrome';
  else if (lower.includes('firefox/') || lower.includes('fxios/')) browser = 'Firefox';
  else if (lower.includes('safari/')) browser = 'Safari';

  const dims =
    screenWidth > 0 && screenHeight > 0 ? ` (${screenWidth}×${screenHeight})` : '';
  return `${os} · ${browser}${dims}`;
}

export function computeHardwareSignature(): string {
  const sw = typeof screen !== 'undefined' ? screen.width : 0;
  const sh = typeof screen !== 'undefined' ? screen.height : 0;
  const cd = typeof screen !== 'undefined' ? screen.colorDepth : 0;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const platform = nav?.platform ?? '';
  const lang = nav?.language ?? '';
  const cores = nav?.hardwareConcurrency ?? 0;
  const ua = nav?.userAgent ?? '';
  const { canvasHash, webglInfo } = getCanvasAndWebGLFingerprint();

  return `hw_${computeSessionFingerprint([
    String(sw),
    String(sh),
    String(cd),
    String(dpr),
    tz,
    platform,
    lang,
    String(cores),
    ua,
    canvasHash,
    webglInfo,
  ])}`;
}

export async function fetchPublicIpAddress(timeoutMs = 2000): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof setTimeout === 'function'
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ip?: unknown };
    return typeof data?.ip === 'string' && data.ip.trim().length > 0
      ? data.ip.trim()
      : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function collectDeviceFingerprint(): Promise<DoctorDeviceInfo> {
  const [persistentDeviceId, ipAddress] = await Promise.all([
    getOrCreatePersistentDeviceId(),
    fetchPublicIpAddress(),
  ]);
  const hardwareSignature = computeHardwareSignature();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const sw = typeof screen !== 'undefined' ? screen.width : 0;
  const sh = typeof screen !== 'undefined' ? screen.height : 0;
  const deviceLabel = describeDeviceFromUserAgent(ua, sw, sh);

  return {
    persistentDeviceId,
    hardwareSignature,
    deviceLabel,
    browserSummary: ua.slice(0, 180),
    ipAddress,
    loginAt: new Date().toISOString(),
  };
}

export function isDifferentDeviceInfo(
  previous: DoctorDeviceInfo | null | undefined,
  current: DoctorDeviceInfo
): boolean {
  if (!previous) return false;
  if (previous.persistentDeviceId === current.persistentDeviceId) return false;
  if (previous.hardwareSignature === current.hardwareSignature) return false;
  return true;
}
