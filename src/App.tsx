import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  auth,
  db,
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
 * - Firebase 인증 상태(authReady, user) 관리
 * - 음악 수업 안내(classrooms/music_main) 실시간 구독
 * - 학생 화면 / 교사 화면 전환 및 연결 점검 모달 제어
 */
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('student');
  const [classroom, setClassroom] = useState<MusicClassroomData>(DEFAULT_MUSIC_CLASSROOM);
  const [firebaseStatus, setFirebaseStatus] = useState<
    'connected' | 'checking' | 'needs_check'
  >('checking');
  const [connectionModalOpen, setConnectionModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // 1. 앱 시작 시 Firebase 연결 상태 확인 및 Auth 상태 구독
  useEffect(() => {
    let active = true;
    testConnection().then((res) => {
      if (!active) return;
      setFirebaseStatus(res.ok && !res.offline ? 'connected' : 'needs_check');
    });

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      setUser(currentUser);
      setAuthReady(true);
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // 2. 로그인된 상태에서 음악 수업 안내 및 추천 조성(classrooms/music_main) 실시간 구독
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

  // Google 팝업 로그인 핸들러
  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      const res = await testConnection();
      setFirebaseStatus(res.ok && !res.offline ? 'connected' : 'needs_check');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('로그인 창이 닫혔습니다. 다시 시도해 주세요.');
      } else {
        setAuthError('로그인 중 문제가 발생했습니다. 팝업 차단 여부를 확인해 주세요.');
      }
    }
  };

  // 로그아웃 핸들러
  const handleSignOut = async () => {
    setAuthError(null);
    try {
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
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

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
            onSignIn={handleSignIn}
          />
        ) : (
          <TeacherDashboard
            classroom={classroom}
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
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
        onSignIn={handleSignIn}
        firebaseStatus={firebaseStatus}
      />
    </div>
  );
}
