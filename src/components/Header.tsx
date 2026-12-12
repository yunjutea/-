import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  AlertCircle,
  LogOut,
  GraduationCap,
  Music,
  Database,
  ShieldCheck,
} from 'lucide-react';
import type { MusicClassroomData, ViewMode } from '../types';

interface HeaderProps {
  classroom: MusicClassroomData;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  firebaseStatus: 'connected' | 'checking' | 'needs_check';
  onOpenConnectionModal: () => void;
  user: User | null;
  authReady: boolean;
  onTeacherSignIn: () => void;
  onSignOut: () => void;
}

/**
 * 상단 헤더 컴포넌트
 * 앱 제목, 현재 수업 과제/추천 조성 안내, 화면 모드 전환(학생 화면 / 교사 화면),
 * Firebase 연결 상태 배지 및 간단 연결 테스트 버튼을 표시합니다.
 */
export function Header({
  classroom,
  viewMode,
  onChangeViewMode,
  firebaseStatus,
  onOpenConnectionModal,
  user,
  authReady,
  onTeacherSignIn,
  onSignOut,
}: HeaderProps) {
  const isGoogleTeacher = Boolean(user && !user.isAnonymous);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* 왼쪽: 앱 제목, 추천 조성 및 현재 과제 안내 문구 */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                {classroom.title || '실시간 음악 코드 진행 학습·공유'}
              </h1>
              <span className="text-xs sm:text-sm text-slate-500 whitespace-nowrap shrink-0">
                추천 조성:{' '}
                <strong className="font-semibold text-blue-700">
                  {classroom.recommendedKey}
                </strong>
              </span>
            </div>
            {classroom.announcement && (
              <p className="mt-1 text-xs sm:text-sm text-slate-600 truncate">
                {classroom.announcement}
              </p>
            )}
          </div>

          {/* 오른쪽: 화면 모드 전환, Firebase 연결 상태 및 테스트 버튼 */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200"
              role="tablist"
              aria-label="화면 모드 전환"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'student'}
                onClick={() => onChangeViewMode('student')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'student'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Music className="w-4 h-4" />
                학생 화면
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'teacher'}
                onClick={() => onChangeViewMode('teacher')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'teacher'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                교사 화면
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenConnectionModal}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                firebaseStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {firebaseStatus === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                Firebase:{' '}
                {firebaseStatus === 'connected'
                  ? '연결됨'
                  : firebaseStatus === 'checking'
                    ? '확인 중'
                    : '확인 필요'}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <Database className="w-3.5 h-3.5 opacity-75 shrink-0" />
              <span>연결 테스트</span>
            </button>

            {/* 학생 화면에서는 Google 로그인 버튼을 숨기고, 교사 화면에서만 선택적으로 관리자 인증 제공 */}
            {authReady && viewMode === 'teacher' && (
              isGoogleTeacher ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-4 h-4 text-slate-500" />
                  교사 인증 해제
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onTeacherSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  title="수업 공지 변경 및 전체 정리를 위한 선택적 교사 Google 인증"
                >
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  교사 관리자 인증
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
