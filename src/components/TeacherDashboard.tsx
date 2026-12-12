import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Hand,
  KeyRound,
  Lock,
  LogIn,
  Music,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { MUSIC_KEYS } from '../musicTheory';
import {
  DEFAULT_TEACHER_PIN,
  MAX_ANNOUNCEMENT_LENGTH,
  MAX_CLASSROOM_TITLE_LENGTH,
  MAX_HINT_TEXT_LENGTH,
  MAX_TEACHER_PIN_LENGTH,
  MIN_TEACHER_PIN_LENGTH,
  PROGRESSION_STATUS_META,
  type ChordSlot,
  type MusicClassroomData,
  type ProgressionStatus,
  type StudentProgressionData,
} from '../types';

interface TeacherDashboardProps {
  classroom: MusicClassroomData;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
}

/**
 * 교사 화면 컴포넌트
 * 1) 교사 비밀번호(기본값 1234, 변경 가능) 확인 후 진입
 * 2) 전체 학생·모둠의 코드 진행 카드 실시간 대시보드 + 제출/도움 요청/발표 현황 요약
 * 3) 수업 주제·추천 조성·코드 힌트 수정, 발표 체크 표시, 테스트 데이터 정리(초기화)
 */
export function TeacherDashboard({
  classroom,
  user,
  authReady,
  onSignIn,
}: TeacherDashboardProps) {
  // 교사 비밀번호 인증 상태
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [serverPin, setServerPin] = useState<string>(DEFAULT_TEACHER_PIN);
  const [isAdminUser, setIsAdminUser] = useState(false);

  // 실시간 학생 코드 진행 카드 목록
  const [submissions, setSubmissions] = useState<StudentProgressionData[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | ProgressionStatus | 'presented'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  // 교사 패널 탭 (실시간 코드 보드 / 수업 안내 · 비밀번호 설정)
  const [activePanel, setActivePanel] = useState<'board' | 'settings'>('board');

  // 수업 설정 편집 폼
  const [editTitle, setEditTitle] = useState(classroom.title);
  const [editAnnouncement, setEditAnnouncement] = useState(classroom.announcement);
  const [editRecommendedKey, setEditRecommendedKey] = useState(classroom.recommendedKey);
  const [editHintText, setEditHintText] = useState(classroom.hintText);
  const [savingClassroom, setSavingClassroom] = useState(false);
  const [classroomNotice, setClassroomNotice] = useState<string | null>(null);

  // 비밀번호 변경 및 데이터 정리 상태
  const [newPin, setNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [confirmResetMode, setConfirmResetMode] = useState<'none' | 'confirm'>('none');
  const [busyCleanup, setBusyCleanup] = useState(false);

  useEffect(() => {
    setEditTitle(classroom.title);
    setEditAnnouncement(classroom.announcement);
    setEditRecommendedKey(classroom.recommendedKey);
    setEditHintText(classroom.hintText);
  }, [classroom]);

  // 교사 관리자 권한 및 서버 저장 비밀번호 확인
  useEffect(() => {
    if (!authReady || !user) {
      setIsAdminUser(false);
      return;
    }

    let active = true;
    const checkAdminAndPin = async () => {
      const isBootstrap =
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && user.emailVerified;

      let hasAdminDoc = false;
      if (!isBootstrap) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          hasAdminDoc = adminSnap.exists();
        } catch {
          hasAdminDoc = false;
        }
      }

      const adminStatus = isBootstrap || hasAdminDoc;
      if (!active) return;
      setIsAdminUser(adminStatus);

      if (adminStatus) {
        try {
          const pinSnap = await getDoc(doc(db, 'classrooms', 'music_main', 'private', 'settings'));
          if (active && pinSnap.exists()) {
            setServerPin(String(pinSnap.data().teacherPin || DEFAULT_TEACHER_PIN));
          }
        } catch {
          // 설정 문서 미생성 시 기본값(1234) 유지
        }
      }
    };

    checkAdminAndPin();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // 교사 잠금 해제 및 관리자 확인 시 전체 학생 코드 진행 실시간 구독
  useEffect(() => {
    if (!authReady || !user || !unlocked || !isAdminUser) {
      return;
    }

    setLoadingList(true);
    setListError(null);

    const path = 'chordProgressions';
    const q = query(collection(db, path), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setLoadingList(false);
        const items: StudentProgressionData[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawChords = Array.isArray(data.chords) ? data.chords : [];
          const chords: ChordSlot[] = rawChords
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
            .map((c) => ({
              chord: String(c.chord || ''),
              degree: String(c.degree || ''),
              notes: String(c.notes || ''),
            }));

          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            nickname: String(data.nickname || '이름없음'),
            selectedKey: String(data.selectedKey || 'C Major'),
            chords,
            status: (data.status as ProgressionStatus) || 'submitted',
            memo: String(data.memo || ''),
            isPresented: Boolean(data.isPresented),
            isDemo: Boolean(data.isDemo),
            updatedAtMs: data.updatedAt?.toMillis?.() || Date.now(),
          };
        });

        // 도움 요청 카드를 최상단에, 그다음 최근 수정 순으로 정렬
        items.sort((a, b) => {
          if (a.status === 'help_needed' && b.status !== 'help_needed') return -1;
          if (b.status === 'help_needed' && a.status !== 'help_needed') return 1;
          return b.updatedAtMs - a.updatedAtMs;
        });

        setSubmissions(items);
      },
      (error) => {
        setLoadingList(false);
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.LIST, path);
        } else {
          setListError('학생 코드 진행 목록을 불러오지 못했습니다. 연결을 확인해 주세요.');
        }
      }
    );

    return unsubscribe;
  }, [authReady, user, unlocked, isAdminUser, retryTick]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === serverPin) {
      setUnlocked(true);
      setPinError(null);
      setPinInput('');
    } else {
      setPinError('비밀번호가 일치하지 않습니다. (기본값 예시: 1234)');
    }
  };

  // 제출 / 도움 요청 / 발표 현황 요약 수치
  const summaryCounts = useMemo(() => {
    return {
      total: submissions.length,
      submitted: submissions.filter((s) => s.status === 'submitted').length,
      helpNeeded: submissions.filter((s) => s.status === 'help_needed').length,
      draft: submissions.filter((s) => s.status === 'draft').length,
      presented: submissions.filter((s) => s.isPresented).length,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    return submissions.filter((s) => {
      if (filterMode === 'presented' && !s.isPresented) return false;
      if (filterMode !== 'all' && filterMode !== 'presented' && s.status !== filterMode) {
        return false;
      }
      if (keyword) {
        const chordText = s.chords.map((c) => c.chord.toLowerCase()).join(' ');
        const match =
          s.nickname.toLowerCase().includes(keyword) ||
          s.memo.toLowerCase().includes(keyword) ||
          s.selectedKey.toLowerCase().includes(keyword) ||
          chordText.includes(keyword);
        if (!match) return false;
      }
      return true;
    });
  }, [submissions, filterMode, searchTerm]);

  // 발표 체크 표시 토글
  const handleTogglePresented = async (item: StudentProgressionData) => {
    if (!user || !isAdminUser) return;
    const path = `chordProgressions/${item.id}`;
    try {
      await updateDoc(doc(db, 'chordProgressions', item.id), {
        isPresented: !item.isPresented,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      } else {
        setClassroomNotice('발표 체크 변경 중 오류가 발생했습니다.');
      }
    }
  };

  // 수업 주제/추천 조성/코드 힌트 저장
  const handleSaveClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdminUser) return;

    const cleanTitle = editTitle.trim();
    const cleanAnnouncement = editAnnouncement.trim();
    const cleanKey = editRecommendedKey.trim() || 'C Major';
    const cleanHint = editHintText.trim();

    if (!cleanTitle) {
      setClassroomNotice('수업 제목을 입력해 주세요.');
      return;
    }

    setSavingClassroom(true);
    setClassroomNotice(null);
    const path = 'classrooms/music_main';
    const ref = doc(db, 'classrooms', 'music_main');

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          title: cleanTitle.slice(0, MAX_CLASSROOM_TITLE_LENGTH),
          announcement: cleanAnnouncement.slice(0, MAX_ANNOUNCEMENT_LENGTH),
          recommendedKey: cleanKey.slice(0, 24),
          hintText: cleanHint.slice(0, MAX_HINT_TEXT_LENGTH),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          title: cleanTitle.slice(0, MAX_CLASSROOM_TITLE_LENGTH),
          announcement: cleanAnnouncement.slice(0, MAX_ANNOUNCEMENT_LENGTH),
          recommendedKey: cleanKey.slice(0, 24),
          hintText: cleanHint.slice(0, MAX_HINT_TEXT_LENGTH),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setClassroomNotice('수업 주제·추천 조성·코드 힌트가 학생 화면에 실시간 반영되었습니다.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, path);
      } else {
        setClassroomNotice('수업 안내 저장 중 오류가 발생했습니다. 다시 시도해 주세요.');
      }
    } finally {
      setSavingClassroom(false);
    }
  };

  // 교사 비밀번호 변경
  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdminUser) return;
    const trimmed = newPin.trim();
    if (trimmed.length < MIN_TEACHER_PIN_LENGTH || trimmed.length > MAX_TEACHER_PIN_LENGTH) {
      setClassroomNotice(
        `비밀번호는 ${MIN_TEACHER_PIN_LENGTH}~${MAX_TEACHER_PIN_LENGTH}자로 입력해 주세요.`
      );
      return;
    }

    setSavingPin(true);
    const path = 'classrooms/music_main/private/settings';
    try {
      await setDoc(doc(db, 'classrooms', 'music_main', 'private', 'settings'), {
        teacherPin: trimmed,
        updatedAt: serverTimestamp(),
      });
      setServerPin(trimmed);
      setNewPin('');
      setClassroomNotice('교사 비밀번호가 안전하게 변경되었습니다.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, path);
      } else {
        setClassroomNotice('비밀번호 변경 중 오류가 발생했습니다.');
      }
    } finally {
      setSavingPin(false);
    }
  };

  // 수업 전 테스트용 데모 코드 진행 3건 추가
  const handleAddDemoProgressions = async () => {
    if (!user || !isAdminUser) return;
    setBusyCleanup(true);
    const suffix = Date.now().toString(36);
    const demos = [
      {
        id: `demo_${suffix}_1`,
        nickname: '1모둠-피아노',
        selectedKey: 'C Major',
        chords: [
          { chord: 'C', degree: 'I', notes: '도 · 미 · 솔' },
          { chord: 'G', degree: 'V', notes: '솔 · 시 · 레' },
          { chord: 'Am', degree: 'vi', notes: '라 · 도 · 미' },
          { chord: 'F', degree: 'IV', notes: '파 · 라 · 도' },
        ],
        status: 'submitted' as ProgressionStatus,
        memo: '따뜻하고 희망찬 느낌의 대중가요 왕도 진행입니다.',
        isPresented: true,
      },
      {
        id: `demo_${suffix}_2`,
        nickname: '2모둠-기타',
        selectedKey: 'A Minor',
        chords: [
          { chord: 'Am', degree: 'i', notes: '라 · 도 · 미' },
          { chord: 'F', degree: 'VI', notes: '파 · 라 · 도' },
          { chord: 'C', degree: 'III', notes: '도 · 미 · 솔' },
          { chord: 'E7', degree: 'V7', notes: '미 · 솔# · 시 · 레' },
        ],
        status: 'help_needed' as ProgressionStatus,
        memo: '4마디 E7 대신 Em을 쓰면 느낌이 어떻게 달라지는지 궁금해요!',
        isPresented: false,
      },
      {
        id: `demo_${suffix}_3`,
        nickname: '학생A',
        selectedKey: 'F Major',
        chords: [
          { chord: 'F', degree: 'I', notes: '파 · 라 · 도' },
          { chord: 'Dm', degree: 'vi', notes: '레 · 파 · 라' },
          { chord: 'Gm', degree: 'ii', notes: '솔 · 시b · 레' },
          { chord: 'C7', degree: 'V7', notes: '도 · 미 · 솔 · 시b' },
        ],
        status: 'submitted' as ProgressionStatus,
        memo: '부드럽고 잔잔한 발라드 분위기를 표현해 보았습니다.',
        isPresented: false,
      },
    ];

    try {
      const batch = writeBatch(db);
      demos.forEach((d) => {
        batch.set(doc(db, 'chordProgressions', d.id), {
          ownerId: user.uid,
          nickname: d.nickname,
          selectedKey: d.selectedKey,
          chords: d.chords,
          status: d.status,
          memo: d.memo,
          isPresented: d.isPresented,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setClassroomNotice('수업 테스트용 샘플 코드 진행 카드 3개를 추가했습니다.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, 'chordProgressions');
      } else {
        setClassroomNotice('데모 데이터 추가 중 오류가 발생했습니다.');
      }
    } finally {
      setBusyCleanup(false);
    }
  };

  // 테스트 데이터 정리(초기화)
  const handleCleanupSubmissions = async (mode: 'demo' | 'all') => {
    if (!user || !isAdminUser) return;
    setBusyCleanup(true);
    try {
      const targets = mode === 'demo' ? submissions.filter((s) => s.isDemo) : submissions;
      const batch = writeBatch(db);
      targets.forEach((item) => {
        batch.delete(doc(db, 'chordProgressions', item.id));
      });
      await batch.commit();
      setConfirmResetMode('none');
      setClassroomNotice(
        mode === 'demo'
          ? `데모 카드 ${targets.length}건을 정리했습니다.`
          : `전체 학생 코드 진행 데이터 ${targets.length}건을 초기화했습니다.`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.DELETE, 'chordProgressions');
      } else {
        setClassroomNotice('데이터 정리 중 오류가 발생했습니다.');
      }
    } finally {
      setBusyCleanup(false);
    }
  };

  const handleDeleteSingleCard = async (id: string) => {
    if (!user || !isAdminUser) return;
    try {
      await deleteDoc(doc(db, 'chordProgressions', id));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.DELETE, `chordProgressions/${id}`);
      } else {
        setClassroomNotice('카드 삭제 중 오류가 발생했습니다.');
      }
    }
  };

  if (authReady && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">교사 계정 로그인이 필요합니다</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            전체 학생의 코드 진행 조회와 수업 안내 문구 관리는 교사 계정으로 로그인한 뒤 비밀번호를 입력해야 열립니다.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            교사 Google 계정으로 로그인
          </button>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <form
          onSubmit={handleUnlock}
          className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-blue-700">
              <KeyRound className="w-5 h-5" />
              <span className="text-xs font-semibold">교사 전용 인증</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">교사 화면 잠금 해제</h2>
            <p className="text-sm text-slate-600">
              학생들이 수업 주제나 전체 기록을 수정하지 못하도록 교사 비밀번호를 확인합니다. (기본값 예시:{' '}
              <code className="font-mono-tabular px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                1234
              </code>
              , 접속 후 변경 가능)
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="music-teacher-pin" className="block text-sm font-medium text-slate-700">
              교사 비밀번호
            </label>
            <input
              id="music-teacher-pin"
              type="password"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError(null);
              }}
              placeholder="비밀번호 입력 (예: 1234)"
              autoComplete="off"
              className="w-full px-4 py-2.5 text-base bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
            {pinError && <p className="text-xs text-rose-600 font-medium">{pinError}</p>}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Unlock className="w-4 h-4" />
            교사 대시보드 열기
          </button>
        </form>
      </div>
    );
  }

  if (unlocked && !isAdminUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-amber-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-amber-800">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900">교사 관리자 권한 확인 필요</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            현재 로그인한 계정은 학생용 일반 계정입니다. 전체 모둠 코드 진행 조회 및 수업 설정 변경은 등록된 교사 계정(
            <code className="font-mono-tabular text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              {BOOTSTRAPPED_ADMIN_EMAIL}
            </code>{' '}
            또는 Firestore <code className="font-mono-tabular text-xs bg-slate-100 px-1.5 py-0.5 rounded">admins</code> 등록 계정)에서만 허용됩니다.
          </p>
          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            잠금 화면으로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 대시보드 상단 제어 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setActivePanel('board')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activePanel === 'board'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            실시간 코드 진행 보드
          </button>
          <button
            type="button"
            onClick={() => setActivePanel('settings')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activePanel === 'settings'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            수업 주제 · 힌트 · 비밀번호 설정
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddDemoProgressions}
            disabled={busyCleanup}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-blue-600" />
            데모 학생 3명 추가
          </button>

          {confirmResetMode === 'none' ? (
            <button
              type="button"
              onClick={() => setConfirmResetMode('confirm')}
              disabled={submissions.length === 0 || busyCleanup}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              테스트 데이터 정리(초기화)
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              <span className="text-xs font-medium text-rose-800">정리 범위:</span>
              <button
                type="button"
                onClick={() => handleCleanupSubmissions('demo')}
                disabled={busyCleanup}
                className="px-2 py-1 text-xs font-semibold text-rose-800 bg-white border border-rose-200 rounded hover:bg-rose-100 whitespace-nowrap shrink-0"
              >
                데모만 삭제
              </button>
              <button
                type="button"
                onClick={() => handleCleanupSubmissions('all')}
                disabled={busyCleanup}
                className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 whitespace-nowrap shrink-0"
              >
                전체 초기화
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetMode('none')}
                className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                취소
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-4 h-4" />
            잠금
          </button>
        </div>
      </div>

      {/* 도움 요청 우선 알림 배너 */}
      {summaryCounts.helpNeeded > 0 && (
        <div
          role="status"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-rose-900">
            <Hand className="w-5 h-5 text-rose-600 shrink-0" />
            <div className="text-sm">
              <span className="font-bold">
                도움 요청 <span className="font-mono-tabular">{summaryCounts.helpNeeded}</span>건
              </span>
              <span aria-hidden="true" className="mx-2 text-rose-300">
                ·
              </span>
              <span className="text-rose-800">
                {submissions
                  .filter((s) => s.status === 'help_needed')
                  .slice(0, 4)
                  .map((s) => s.nickname)
                  .join(', ')}
                {summaryCounts.helpNeeded > 4 ? ` 외 ${summaryCounts.helpNeeded - 4}명` : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActivePanel('board');
              setFilterMode('help_needed');
            }}
            className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-white border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            도움 요청만 보기
          </button>
        </div>
      )}

      {classroomNotice && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-3 text-sm text-blue-900">
          <span>{classroomNotice}</span>
          <button
            type="button"
            onClick={() => setClassroomNotice(null)}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            닫기
          </button>
        </div>
      )}

      {activePanel === 'board' && (
        <div className="space-y-6">
          {/* 제출 / 도움 요청 / 발표 현황 요약 */}
          <section
            aria-label="수업 참여 요약"
            className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
          >
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">참여 학생 · 모둠</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular">
                {summaryCounts.total}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>제출 완료</span>
              </div>
              <div className="text-2xl font-bold text-emerald-700 font-mono-tabular">
                {summaryCounts.submitted}
              </div>
            </div>
            <div
              className={`border rounded-xl p-4 space-y-1 ${
                summaryCounts.helpNeeded > 0
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
                <Hand className="w-3.5 h-3.5" />
                <span>도움 요청</span>
              </div>
              <div className="text-2xl font-bold text-rose-700 font-mono-tabular">
                {summaryCounts.helpNeeded}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-blue-700">
                <Music className="w-3.5 h-3.5" />
                <span>발표 체크</span>
              </div>
              <div className="text-2xl font-bold text-blue-700 font-mono-tabular">
                {summaryCounts.presented}
              </div>
            </div>
          </section>

          {/* 필터 & 검색 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {(
                [
                  { key: 'all', label: `전체 (${summaryCounts.total})` },
                  { key: 'help_needed', label: `도움 요청 (${summaryCounts.helpNeeded})` },
                  { key: 'submitted', label: `제출 완료 (${summaryCounts.submitted})` },
                  { key: 'presented', label: `발표 완료 (${summaryCounts.presented})` },
                  { key: 'draft', label: `작성 중 (${summaryCounts.draft})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterMode(tab.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 font-mono-tabular ${
                    filterMode === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="닉네임, 조성, 코드 검색"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* 학생 코드 진행 카드 목록 */}
          {listError ? (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-rose-800">{listError}</p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-rose-800 bg-white border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                다시 연결하기
              </button>
            </div>
          ) : loadingList ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              실시간 코드 진행 카드를 불러오는 중입니다...
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm text-slate-600">
                {submissions.length === 0
                  ? '아직 제출된 코드 진행이 없습니다. 학생 화면에서 코드를 저장하거나 상단의 "데모 학생 3명 추가"를 눌러 테스트해 보세요.'
                  : '선택한 필터 조건에 맞는 카드가 없습니다.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSubmissions.map((item) => {
                const meta = PROGRESSION_STATUS_META[item.status];
                return (
                  <article
                    key={item.id}
                    className={`bg-white rounded-xl p-4 sm:p-5 border flex flex-col justify-between gap-4 ${
                      item.status === 'help_needed'
                        ? 'border-rose-300 ring-1 ring-rose-200'
                        : item.isPresented
                          ? 'border-blue-200'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* 카드 상단 메타 + 상태 */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-semibold text-blue-700">{item.selectedKey}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {new Date(item.updatedAtMs).toLocaleTimeString('ko-KR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {item.isDemo && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>데모</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 truncate mt-0.5">
                            {item.nickname}
                          </h3>
                        </div>

                        <div
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold shrink-0 ${meta.surfaceClass}`}
                        >
                          {item.status === 'help_needed' && <Hand className="w-3.5 h-3.5" />}
                          {item.status === 'submitted' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>{meta.shortLabel}</span>
                        </div>
                      </div>

                      {/* 마디별 코드 진행 스트립 */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {item.chords.map((c, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-0.5"
                            title={`${idx + 1}마디: ${c.chord} (${c.degree}) · ${c.notes}`}
                          >
                            <div className="text-[10px] font-mono-tabular text-slate-400">
                              M{idx + 1}
                            </div>
                            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              {c.chord}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-blue-700 truncate">
                              {c.degree || '-'}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 한 줄 분위기/의도 메모 */}
                      {item.memo && (
                        <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                          {item.memo}
                        </p>
                      )}
                    </div>

                    {/* 발표 체크 표시 및 카드 삭제 */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePresented(item)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          item.isPresented
                            ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {item.isPresented ? (
                          <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{item.isPresented ? '발표 완료' : '발표 체크'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSingleCard(item.id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        삭제
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activePanel === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 수업 주제, 추천 조성, 코드 힌트 변경 */}
          <form
            onSubmit={handleSaveClassroom}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">
                수업 주제 · 추천 조성 · 코드 힌트 설정
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                저장하면 모든 학생 화면의 상단 안내와 추천 조성이 실시간으로 바뀝니다.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="music-classroom-title"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  수업 제목 (최대 {MAX_CLASSROOM_TITLE_LENGTH}자)
                </label>
                <input
                  id="music-classroom-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={MAX_CLASSROOM_TITLE_LENGTH}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="music-recommended-key"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  오늘의 추천 조성
                </label>
                <select
                  id="music-recommended-key"
                  value={editRecommendedKey}
                  onChange={(e) => setEditRecommendedKey(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                >
                  {MUSIC_KEYS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.koreanName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="music-classroom-announcement"
                    className="block text-sm font-medium text-slate-700"
                  >
                    상단 수업 과제 안내 문구
                  </label>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {editAnnouncement.length}/{MAX_ANNOUNCEMENT_LENGTH}자
                  </span>
                </div>
                <input
                  id="music-classroom-announcement"
                  type="text"
                  value={editAnnouncement}
                  onChange={(e) => setEditAnnouncement(e.target.value)}
                  maxLength={MAX_ANNOUNCEMENT_LENGTH}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="music-classroom-hint"
                    className="block text-sm font-medium text-slate-700"
                  >
                    추천 코드 진행 및 힌트 문구
                  </label>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {editHintText.length}/{MAX_HINT_TEXT_LENGTH}자
                  </span>
                </div>
                <input
                  id="music-classroom-hint"
                  type="text"
                  value={editHintText}
                  onChange={(e) => setEditHintText(e.target.value)}
                  maxLength={MAX_HINT_TEXT_LENGTH}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingClassroom}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {savingClassroom ? '저장 중...' : '수업 안내 저장 및 공유'}
              </button>
            </div>
          </form>

          {/* 교사 비밀번호 변경 카드 */}
          <form
            onSubmit={handleSaveNewPin}
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 h-fit"
          >
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">교사 비밀번호 변경</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                현재 비밀번호는 교사 전용 비공개 설정에 저장됩니다. (기본값: 1234)
              </p>
            </div>
            <div>
              <label
                htmlFor="music-new-pin"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                새 비밀번호 ({MIN_TEACHER_PIN_LENGTH}~{MAX_TEACHER_PIN_LENGTH}자)
              </label>
              <input
                id="music-new-pin"
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                minLength={MIN_TEACHER_PIN_LENGTH}
                maxLength={MAX_TEACHER_PIN_LENGTH}
                placeholder="새 비밀번호 입력"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingPin || newPin.trim().length < MIN_TEACHER_PIN_LENGTH}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-4 h-4" />
              {savingPin ? '변경 중...' : '비밀번호 변경하기'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
