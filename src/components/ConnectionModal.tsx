import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  Play,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  firebaseConfigMeta,
  hasValidFirebaseConfig,
  runReadWriteDeleteCheck,
} from '../firebase';
import { MANUAL_RECOVERY_PROMPT, type ConnectionCheckStep } from '../types';

interface ConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onRetryAnon: () => void;
  firebaseStatus: 'connected' | 'checking' | 'needs_check';
}

/**
 * Firebase 연결 상태 점검 및 AI Studio 수동 복구 가이드 모달
 * - 현재 프로젝트/DB 연결 상태 표시
 * - 샘플 문서 쓰기 -> 읽기 -> 삭제 왕복 테스트 실행
 * - 설정 누락 시 AI Studio에 붙여넣을 수 있는 복구 문구 복사 제공
 */
export function ConnectionModal({
  isOpen,
  onClose,
  user,
  onRetryAnon,
  firebaseStatus,
}: ConnectionModalProps) {
  const [steps, setSteps] = useState<ConnectionCheckStep[]>([
    { label: '1. 테스트 문서 쓰기 (CREATE)', status: 'idle' },
    { label: '2. 서버에서 읽기 (GET)', status: 'idle' },
    { label: '3. 테스트 문서 삭제 (DELETE)', status: 'idle' },
  ]);
  const [running, setRunning] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleRunTest = async () => {
    if (!user) {
      setCheckError('익명 수업 세션이 아직 연결되지 않았습니다. Firebase 콘솔에서 익명 로그인을 활성화했는지 확인한 뒤 다시 연결해 주세요.');
      return;
    }

    setRunning(true);
    setCheckError(null);
    setSteps([
      { label: '1. 테스트 문서 쓰기 (CREATE)', status: 'running' },
      { label: '2. 서버에서 읽기 (GET)', status: 'idle' },
      { label: '3. 테스트 문서 삭제 (DELETE)', status: 'idle' },
    ]);

    try {
      const res = await runReadWriteDeleteCheck(user.uid);
      setSteps([
        { label: '1. 테스트 문서 쓰기 (CREATE)', status: 'success', detail: `${res.writeMs}ms` },
        { label: '2. 서버에서 읽기 (GET)', status: 'success', detail: `${res.readMs}ms` },
        { label: '3. 테스트 문서 삭제 (DELETE)', status: 'success', detail: `${res.deleteMs}ms` },
      ]);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setCheckError(
        msg.includes('Missing or insufficient permissions')
          ? 'Firestore 보안 규칙 권한 오류입니다. 규칙 배포 상태를 확인해 주세요.'
          : 'Firestore 연결 테스트 중 오류가 발생했습니다. 네트워크나 설정값을 확인해 주세요.'
      );
      setSteps((prev) =>
        prev.map((s) => (s.status === 'running' ? { ...s, status: 'error' } : s))
      );
    } finally {
      setRunning(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(MANUAL_RECOVERY_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 접근 불가 환경 대비
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connection-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-blue-600 shrink-0" />
            <h2 id="connection-modal-title" className="text-lg font-bold text-slate-900">
              Firebase 연결 상태 및 점검
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            aria-label="창 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 현재 연결 요약 */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">초기화 설정 상태</span>
            <span
              className={`font-semibold ${
                hasValidFirebaseConfig && firebaseStatus === 'connected'
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {hasValidFirebaseConfig
                ? firebaseStatus === 'connected'
                  ? '정상 연결됨'
                  : '연결 확인 필요'
                : '설정 누락'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Project ID</span>
            <code className="font-mono-tabular text-slate-800">{firebaseConfigMeta.projectId}</code>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Firestore Database ID</span>
            <code className="font-mono-tabular text-slate-800">
              {firebaseConfigMeta.firestoreDatabaseId}
            </code>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">수업 세션 상태</span>
            <span className="font-medium text-slate-800">
              {user
                ? user.isAnonymous
                  ? '익명 세션 연결됨 (Google 로그인 불필요)'
                  : '교사 Google 인증됨'
                : '세션 미연결 (익명 로그인 확인 필요)'}
            </span>
          </div>
        </div>

        {/* 쓰기·읽기·삭제 작동 점검 */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">샘플 문서 쓰기·읽기·삭제 점검</h3>
              <p className="text-xs text-slate-500">
                임시 테스트 문서를 생성하고 읽어온 뒤 즉시 삭제하여 작동을 검증합니다.
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={handleRunTest}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? '점검 중...' : '연결 테스트 실행'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetryAnon}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                세션 다시 연결
              </button>
            )}
          </div>

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {steps.map((step) => (
              <div
                key={step.label}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <span className="text-slate-700 font-medium">{step.label}</span>
                <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                  {step.status === 'idle' && <span className="text-slate-400">대기</span>}
                  {step.status === 'running' && <span className="text-blue-600">진행 중</span>}
                  {step.status === 'success' && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      성공 ({step.detail})
                    </span>
                  )}
                  {step.status === 'error' && (
                    <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                      <AlertCircle className="w-4 h-4" />
                      실패
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>

          {checkError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
              {checkError}
            </p>
          )}
        </div>

        {/* 설정 누락 시 수동 복구 가이드 */}
        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            연동 누락 시 AI Studio 비상 복구 문구
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            만약 자동 연동 후 <code className="font-mono-tabular">.env</code> 또는{' '}
            <code className="font-mono-tabular">firebase.js</code> 설정 연결이 빠졌을 때는 아래 문구를 복사해 AI Studio 채팅창에 그대로 입력해 주세요.
          </p>
          <div className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono-tabular leading-relaxed flex items-start justify-between gap-3">
            <span>{MANUAL_RECOVERY_PROMPT}</span>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-sans font-medium bg-slate-800 hover:bg-slate-700 text-white rounded border border-slate-700 whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? '복사됨' : '복사'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
