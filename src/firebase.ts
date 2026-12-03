import { initializeApp } from 'firebase/app';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyDQGiQxZh_wC52yUJMWZ-IzwTVo2068H3w',
  authDomain: 'kirkuk-doctors-allocation.firebaseapp.com',
  projectId: 'kirkuk-doctors-allocation',
  storageBucket: 'kirkuk-doctors-allocation.firebasestorage.app',
  messagingSenderId: '683242084131',
  appId: '1:683242084131:web:5b47aac5e18bbdac67de96',
  measurementId: 'G-8SBR125XYP',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  projectId: string;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    projectId: firebaseConfig.projectId,
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  errorMessage?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { connected: false, errorMessage: 'المتصفح غير متصل بالإنترنت' };
  }
  try {
    await getDocFromServer(doc(db, 'system', 'config'));
    return { connected: true };
  } catch (error) {
    const info = logFirestoreError(error, OperationType.GET, 'system/config');
    return {
      connected: false,
      errorMessage: info.error,
    };
  }
}
