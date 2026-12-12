import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, ExternalLink, LogIn, RefreshCw } from 'lucide-react';
import {
  auth,
  db,
  firebaseConfigMeta,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import { Header } from './components/Header';
import { StudentView } from './components/StudentView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { ConnectionModal } from './components/ConnectionModal';
import {
  DEFAULT_MUSIC_CLASSROOM,
  type MusicClassroomData,
  type ViewMode,
} from './types';

/**
 * 실시간 음악 코드 진행 학습·공유 웹앱 루트 컴포넌트
 * - Google 로그인 없이 바로 이용할 수 있도록 자동 익명 세션(signInAnonymously) 연결
 * - 음악 수업 안내(classrooms/music_main) 실시간 구독
 * - 학생 화면 / 교사 화면 전환 및 연결 점검 모달 제어
 */
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [anonSetupNeeded, setAnonSetupNeeded] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('student');
  const [classroom, setClassroom] = useState<MusicClassroomData>(DEFAULT_MUSIC_CLASSROOM);
  const [firebaseStatus, setFirebaseStatus] = useState<
    'connected' | 'checking' | 'needs_check'
  >('checking');
  const [connectionModalOpen, setConnectionModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const anonAttemptedRef = useRef(false);

  const connectAnonymousSession = useCallback(async () => {
    setAuthError(null);
    try {
      await signInAnonymously(auth);
      setAnonSetupNeeded(false);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      const msg = error instanceof Error ? error.message : String(error);
      if (
        code.includes('admin-restricted-operation') ||
        code.includes('operation-not-allowed') ||
        msg.includes('admin-restricted-operation') ||
        msg.includes('operation-not-allowed')
      ) {
        setAnonSetupNeeded(true);
      } else {
        setAuthError('수업 세션 연결 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
      setAuthReady(true);
    }
  }, []);

  // 1. 앱 시작 시 Firebase 연결 상태 확인 및 자동 익명 세션 연결
  useEffect(() => {
    let active = true;
    testConnection().then((res) => {
      if (!active) return;
      setFirebaseStatus(res.ok && !res.offline ? 'connected' : 'needs_check');
    });

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      if (currentUser) {
        setUser(currentUser);
        setAnonSetupNeeded(false);
        setAuthReady(true);
        return;
      }

      setUser(null);
      if (!anonAttemptedRef.current) {
        anonAttemptedRef.current = true;
        connectAnonymousSession();
      } else {
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, [connectAnonymousSession]);

  // 2. 세션 연결 후 음악 수업 안내 및 추천 조성(classrooms/music_main) 실시간 구독
  useEffect(() => {
    if (!authReady || !user) {
      setClassroom(DEFAULT_MUSIC_CLASSROOM);
      return;
    }

    const classroomPath = 'classrooms/music_main';
    const classroomRef = doc(db, 'classrooms', 'music_main');

    const unsubscribe = onSnapshot(
      classroomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setClassroom(DEFAULT_MUSIC_CLASSROOM);
          return;
        }
        const data = snapshot.data();
        setClassroom({
          title: String(data.title || DEFAULT_MUSIC_CLASSROOM.title),
          announcement: String(data.announcement || ''),
          recommendedKey: String(data.recommendedKey || DEFAULT_MUSIC_CLASSROOM.recommendedKey),
          hintText: String(data.hintText || ''),
        });
      },
      (error) => {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.GET, classroomPath);
        } else {
          setFirebaseStatus('needs_check');
        }
      }
    );

    return unsubscribe;
  }, [authReady, user]);

  // 교사용 선택적 Google 로그인 핸들러 (학생은 로그인 불필요)
  const handleTeacherGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAnonSetupNeeded(false);
      const res = await testConnection();
      setFirebaseStatus(res.ok && !res.offline ? 'connected' : 'needs_check');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Google 인증 창이 닫혔습니다.');
      } else {
        setAuthError('Google 인증 중 문제가 발생했습니다. 팝업 차단 여부를 확인해 주세요.');
      }
    }
  };

  // Google 로그아웃 시 다시 익명 세션으로 복귀
  const handleSignOutToAnonymous = async () => {
    setAuthError(null);
    try {
      anonAttemptedRef.current = false;
      await signOut(auth);
    } catch {
      setAuthError('로그아웃 중 오류가 발생했습니다.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Header
        classroom={classroom}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        firebaseStatus={firebaseStatus}
        onOpenConnectionModal={() => setConnectionModalOpen(true)}
        user={user}
        authReady={authReady}
        onTeacherSignIn={handleTeacherGoogleSignIn}
        onSignOut={handleSignOutToAnonymous}
      />

      {/* Firebase 익명 인증이 콘솔에서 아직 켜지지 않은 경우 1회성 안내 */}
      {anonSetupNeeded && !user && (
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-5">
          <div className="p-4 sm:p-5 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
            <div className="flex items-start gap-2.5 text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm">
                <p className="font-bold">
                  Google 로그인 없이 바로 사용하려면 Firebase 콘솔에서 “익명 로그인”을 켜주세요
                </p>
                <p className="text-amber-800 leading-relaxed">
                  Firebase 콘솔 → <strong>Authentication</strong> → <strong>Sign-in method</strong> →{' '}
                  <strong>익명(Anonymous)</strong> 사용 설정 후 저장하면 모든 학생이 로그인 창 없이 바로 저장할 수 있습니다.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-7">
              <a
                href={`https://console.firebase.google.com/project/${firebaseConfigMeta.projectId}/authentication/providers`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Firebase 콘솔 열기
              </a>
              <button
                type="button"
                onClick={connectAnonymousSession}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                설정을 켰습니다 (다시 연결)
              </button>
              <button
                type="button"
                onClick={handleTeacherGoogleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                임시 Google 로그인으로 테스트
              </button>
            </div>
          </div>
        </div>
      )}

      {authError && (
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs sm:text-sm text-rose-800">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-xs font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {viewMode === 'student' ? (
          <StudentView
            classroom={classroom}
            user={user}
            authReady={authReady}
            anonSetupNeeded={anonSetupNeeded}
          />
        ) : (
          <TeacherDashboard
            classroom={classroom}
            user={user}
            authReady={authReady}
            onTeacherSignIn={handleTeacherGoogleSignIn}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>실시간 음악 코드 진행 학습·공유 · 개인정보 비저장 원칙 적용</span>
          <button
            type="button"
            onClick={() => setConnectionModalOpen(true)}
            className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline whitespace-nowrap shrink-0"
          >
            Firebase 연결 점검 및 복구 안내
          </button>
        </div>
      </footer>

      <ConnectionModal
        isOpen={connectionModalOpen}
        onClose={() => setConnectionModalOpen(false)}
        user={user}
        onRetryAnon={connectAnonymousSession}
        firebaseStatus={firebaseStatus}
      />
    </div>
  );
}
