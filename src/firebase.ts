/**
 * Firebase 초기화 및 Firestore 연결 점검/에러 처리 모듈
 * Google AI Studio 자동 연동 파일(firebase-applet-config.json)을 우선 사용하고,
 * 필요 시 Vite 환경변수(VITE_FIREBASE_*)를 보조 설정으로 불러옵니다.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
// AI Studio 자동 생성 설정 파일이 없어도(예: GitHub/Vercel 환경변수 배포 시) 빌드가 깨지지 않도록 안전하게 로드합니다.
const configModules = import.meta.glob('../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: Record<string, string> }>;
const appletFirebaseConfig = configModules['../firebase-applet-config.json']?.default ?? {};

// Vercel 환경변수 / .env.local(VITE_FIREBASE_*) 우선 적용, 미설정 시 AI Studio 자동 설정 사용
const resolvedConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || appletFirebaseConfig.apiKey || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || appletFirebaseConfig.authDomain || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || appletFirebaseConfig.projectId || '',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || appletFirebaseConfig.storageBucket || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    appletFirebaseConfig.messagingSenderId ||
    '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || appletFirebaseConfig.appId || '',
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID ||
    appletFirebaseConfig.firestoreDatabaseId ||
    '(default)',
};

export const hasValidFirebaseConfig = Boolean(
  resolvedConfig.apiKey && resolvedConfig.projectId && resolvedConfig.appId
);

export const firebaseConfigMeta = {
  projectId: resolvedConfig.projectId || '미설정',
  firestoreDatabaseId: resolvedConfig.firestoreDatabaseId || '(default)',
  authDomain: resolvedConfig.authDomain || '미설정',
};

let app: FirebaseApp;
let db: Firestore;
let auth: Auth;

if (hasValidFirebaseConfig) {
  app = initializeApp({
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    storageBucket: resolvedConfig.storageBucket,
    messagingSenderId: resolvedConfig.messagingSenderId,
    appId: resolvedConfig.appId,
  });
  // AI Studio에서 프로비저닝된 전용 Firestore 데이터베이스 ID를 반드시 명시합니다.
  db = getFirestore(app, resolvedConfig.firestoreDatabaseId);
  auth = getAuth(app);
} else {
  // 설정값이 비어 있는 예외 상황에서도 화면이 멈추지 않도록 안전하게 처리
  app = initializeApp({
    apiKey: 'missing-config',
    authDomain: 'missing.firebaseapp.com',
    projectId: 'missing-project',
    appId: '1:000000000000:web:missing',
  });
  db = getFirestore(app);
  auth = getAuth(app);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { app, db, auth };

// 교사 부트스트랩 관리자 이메일 확인 (화면 권한 안내용)
export const BOOTSTRAPPED_ADMIN_EMAIL = 'hyj012012@gmail.com';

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
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Firestore 권한/요청 오류를 구조화된 JSON 문자열로 감싸서 디버깅과 ErrorBoundary 처리를 돕습니다.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * 앱 시작 시 서버 연결 상태를 확인하는 기본 점검 함수
 */
export async function testConnection(): Promise<{ ok: boolean; offline: boolean; message: string }> {
  if (!hasValidFirebaseConfig) {
    return {
      ok: false,
      offline: true,
      message: 'Firebase 설정 파일이 비어 있습니다.',
    };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, offline: false, message: 'Firestore 서버와 정상 연결되었습니다.' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, offline: true, message: '오프라인 상태이거나 Firebase 설정 확인이 필요합니다.' };
    }
    // 서버에 도달했으나 문서가 없거나 미로그인 권한 응답이 온 경우 서버 자체는 온라인 상태
    return { ok: true, offline: false, message: 'Firestore 서버 응답 확인됨' };
  }
}

/**
 * 연결 점검 모달에서 사용하는 실제 쓰기 -> 읽기 -> 삭제 왕복 테스트
 */
export async function runReadWriteDeleteCheck(uid: string): Promise<{
  writeMs: number;
  readMs: number;
  deleteMs: number;
}> {
  const checkId = `check_${uid.slice(0, 12)}_${Date.now()}`;
  const path = `connectionChecks/${checkId}`;
  const ref = doc(db, 'connectionChecks', checkId);

  const t1 = performance.now();
  try {
    await setDoc(ref, {
      ownerId: uid,
      message: '교실 웹앱 Firestore 연결 점검 문서',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  const writeMs = Math.round(performance.now() - t1);

  const t2 = performance.now();
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) {
      throw new Error('테스트 문서를 서버에서 읽을 수 없습니다.');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  const readMs = Math.round(performance.now() - t2);

  const t3 = performance.now();
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  const deleteMs = Math.round(performance.now() - t3);

  return { writeMs, readMs, deleteMs };
}
