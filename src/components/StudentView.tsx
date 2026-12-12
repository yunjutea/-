import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eraser,
  Hand,
  Lock,
  LogIn,
  Music2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getKeyDefinition, MUSIC_KEYS, resolveChordSlot } from '../musicTheory';
import {
  DEFAULT_MEASURES_COUNT,
  MAX_CHORD_LENGTH,
  MAX_MEASURES_COUNT,
  MAX_MEMO_LENGTH,
  MAX_NICKNAME_LENGTH,
  PROGRESSION_STATUS_META,
  type ChordSlot,
  type MusicClassroomData,
  type ProgressionStatus,
  type StudentProgressionData,
} from '../types';

interface StudentViewProps {
  classroom: MusicClassroomData;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
}

const EMPTY_SLOT: ChordSlot = { chord: '', degree: '', notes: '' };

function createInitialMeasures(count = DEFAULT_MEASURES_COUNT): (ChordSlot | null)[] {
  return Array.from({ length: count }, () => null);
}

/**
 * 학생 화면 컴포넌트
 * 1) 비식별 닉네임/모둠명 입력 (실명·학번 입력 금지 안내 포함)
 * 2) 조성 선택 + 마디별 코드 입력 (다이아토닉 코드 버튼 & 직접 입력 + 디그리/구성음 힌트)
 * 3) 내 코드 진행 분위기/의도 한 줄 메모(최대 80자) + 실시간 저장
 */
export function StudentView({ classroom, user, authReady, onSignIn }: StudentViewProps) {
  const [nickname, setNickname] = useState('');
  const [selectedKey, setSelectedKey] = useState(classroom.recommendedKey || 'C Major');
  const [measures, setMeasures] = useState<(ChordSlot | null)[]>(() => createInitialMeasures(4));
  const [activeMeasureIdx, setActiveMeasureIdx] = useState(0);
  const [customChordInput, setCustomChordInput] = useState('');
  const [status, setStatus] = useState<ProgressionStatus>('submitted');
  const [memo, setMemo] = useState('');

  const [existingRecord, setExistingRecord] = useState<StudentProgressionData | null>(null);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const keyDef = getKeyDefinition(selectedKey);

  // 교사 추천 조성이 바뀌고 아직 학생 기록이 없으면 기본 조성을 맞춰줌
  useEffect(() => {
    if (!existingRecord && classroom.recommendedKey) {
      setSelectedKey(classroom.recommendedKey);
    }
  }, [classroom.recommendedKey, existingRecord]);

  // 로그인한 학생 본인의 문서(chordProgressions/{uid})만 실시간 구독
  useEffect(() => {
    if (!authReady || !user) {
      setExistingRecord(null);
      return;
    }

    setLoadingRecord(true);
    setErrorMsg(null);
    const docPath = `chordProgressions/${user.uid}`;
    const docRef = doc(db, 'chordProgressions', user.uid);

    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        setLoadingRecord(false);
        if (snapshot.exists()) {
          const data = snapshot.data();
          const rawChords = Array.isArray(data.chords) ? data.chords : [];
          const parsedChords: ChordSlot[] = rawChords
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
            .map((c) => ({
              chord: String(c.chord || ''),
              degree: String(c.degree || ''),
              notes: String(c.notes || ''),
            }))
            .filter((c) => c.chord.length > 0);

          const loaded: StudentProgressionData = {
            id: snapshot.id,
            ownerId: String(data.ownerId || user.uid),
            nickname: String(data.nickname || ''),
            selectedKey: String(data.selectedKey || classroom.recommendedKey || 'C Major'),
            chords: parsedChords,
            status: (data.status as ProgressionStatus) || 'submitted',
            memo: String(data.memo || ''),
            isPresented: Boolean(data.isPresented),
            isDemo: Boolean(data.isDemo),
            updatedAtMs: data.updatedAt?.toMillis?.() || Date.now(),
          };

          setExistingRecord(loaded);
          setNickname(loaded.nickname);
          setSelectedKey(loaded.selectedKey);
          setStatus(loaded.status);
          setMemo(loaded.memo);

          const targetLen = Math.max(DEFAULT_MEASURES_COUNT, parsedChords.length);
          const padded: (ChordSlot | null)[] = Array.from(
            { length: Math.min(targetLen, MAX_MEASURES_COUNT) },
            (_, idx) => parsedChords[idx] || null
          );
          setMeasures(padded);
        } else {
          setExistingRecord(null);
        }
      },
      (error) => {
        setLoadingRecord(false);
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.GET, docPath);
        } else {
          setErrorMsg('내 코드 진행 기록을 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
        }
      }
    );

    return unsubscribe;
  }, [authReady, user, retryTick, classroom.recommendedKey]);

  // 다이아토닉 코드 버튼 클릭 시 현재 선택된 마디에 채우고 다음 마디로 이동
  const handleSelectDiatonicChord = (slot: ChordSlot) => {
    setMeasures((prev) => {
      const next = [...prev];
      next[activeMeasureIdx] = slot;
      return next;
    });
    setActiveMeasureIdx((prev) => (prev + 1 < measures.length ? prev + 1 : prev));
    setSaveMessage(null);
    setErrorMsg(null);
  };

  // 직접 입력 코드 적용
  const handleApplyCustomChord = () => {
    const trimmed = customChordInput.trim();
    if (!trimmed) {
      setErrorMsg('직접 입력할 코드 이름을 입력해 주세요. (예: Fmaj7, G7)');
      return;
    }
    if (trimmed.length > MAX_CHORD_LENGTH) {
      setErrorMsg(`코드 이름은 최대 ${MAX_CHORD_LENGTH}자까지 입력할 수 있습니다.`);
      return;
    }
    const resolved = resolveChordSlot(selectedKey, trimmed);
    handleSelectDiatonicChord(resolved);
    setCustomChordInput('');
  };

  // 추천 프리셋 4마디 채우기
  const handleApplyPreset = (indices: number[]) => {
    const filled = indices.map((idx) => keyDef.chords[idx] || keyDef.chords[0]);
    setMeasures((prev) => {
      const len = Math.max(4, prev.length);
      return Array.from({ length: len }, (_, i) => filled[i] || prev[i] || null);
    });
    setActiveMeasureIdx(0);
    setSaveMessage(null);
    setErrorMsg(null);
  };

  // 마디 추가 (최대 8마디) / 비우기
  const handleAddMeasure = () => {
    if (measures.length >= MAX_MEASURES_COUNT) return;
    setMeasures((prev) => [...prev, null]);
  };

  const handleRemoveLastMeasure = () => {
    if (measures.length <= 2) return;
    setMeasures((prev) => prev.slice(0, -1));
    setActiveMeasureIdx((prev) => Math.min(prev, measures.length - 2));
  };

  const handleClearMeasure = (idx: number) => {
    setMeasures((prev) => prev.map((m, i) => (i === idx ? null : m)));
    setActiveMeasureIdx(idx);
    setSaveMessage(null);
  };

  // 저장 전 입력값 검증 및 Firestore 저장
  const handleSaveProgression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('먼저 상단의 "수업 참여(로그인)" 버튼으로 로그인해 주세요.');
      return;
    }

    const trimmedNickname = nickname.trim();
    const trimmedMemo = memo.trim();
    const validChords = measures.filter((m): m is ChordSlot => Boolean(m && m.chord.trim().length > 0));

    if (!trimmedNickname) {
      setErrorMsg('비식별 닉네임 또는 모둠명을 입력해 주세요. (빈 칸은 저장할 수 없습니다)');
      return;
    }
    if (trimmedNickname.length > MAX_NICKNAME_LENGTH) {
      setErrorMsg(`닉네임은 최대 ${MAX_NICKNAME_LENGTH}자까지 입력할 수 있습니다.`);
      return;
    }
    if (validChords.length === 0) {
      setErrorMsg('최소 1개 이상의 마디에 코드를 선택해 주세요. 비어 있는 코드 진행은 저장할 수 없습니다.');
      return;
    }
    if (trimmedMemo.length > MAX_MEMO_LENGTH) {
      setErrorMsg(`분위기/의도 메모는 최대 ${MAX_MEMO_LENGTH}자까지 입력할 수 있습니다.`);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSaveMessage(null);

    const sanitizedChords: ChordSlot[] = validChords.slice(0, MAX_MEASURES_COUNT).map((c) => ({
      chord: c.chord.trim().slice(0, MAX_CHORD_LENGTH),
      degree: (c.degree || '').trim().slice(0, 12),
      notes: (c.notes || '').trim().slice(0, 30),
    }));

    const docPath = `chordProgressions/${user.uid}`;
    const docRef = doc(db, 'chordProgressions', user.uid);

    try {
      if (existingRecord) {
        await updateDoc(docRef, {
          nickname: trimmedNickname,
          selectedKey,
          chords: sanitizedChords,
          status,
          memo: trimmedMemo,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          ownerId: user.uid,
          nickname: trimmedNickname,
          selectedKey,
          chords: sanitizedChords,
          status,
          memo: trimmedMemo,
          isPresented: false,
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSaveMessage(
        status === 'help_needed'
          ? '선생님 화면에 도움 요청과 현재 코드 진행이 전달되었습니다.'
          : '내 코드 진행이 교사 화면에 실시간으로 저장되었습니다!'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(error, OperationType.WRITE, docPath);
      } else {
        setErrorMsg('저장에 실패했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
      }
    } finally {
      setSaving(false);
    }
  };

  const filledMeasureCount = measures.filter((m) => m && m.chord.trim().length > 0).length;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* 개인정보 보호 최우선 안내 배너 */}
      <section
        aria-label="개인정보 보호 안내"
        className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex items-start gap-3"
      >
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-amber-950">
            개인정보 보호 안내 (실명·학번 입력 금지)
          </h2>
          <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
            실제 이름, 학번, 연락처 등 개인정보는 절대 입력하지 마세요.{' '}
            <span className="font-medium">“1모둠-피아노”, “학생A”</span>처럼 비식별 닉네임이나 모둠명만 입력해 주세요.
          </p>
        </div>
      </section>

      {/* 교사 힌트 안내 문구 */}
      {classroom.hintText && (
        <section className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5 flex items-center gap-3 text-xs sm:text-sm text-slate-700">
          <Music2 className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{classroom.hintText}</span>
        </section>
      )}

      {/* 미로그인 상태 안내 */}
      {authReady && !user && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <LogIn className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-slate-900">
              내 코드 진행을 공유하려면 로그인하세요
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              본인 작성 기록만 안전하게 수정하고 다른 모둠의 코드를 보호하기 위해 Google 로그인 세션을 사용합니다. 개인정보(이메일·실명)는 저장되지 않습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            Google 계정으로 수업 참여하기
          </button>
        </section>
      )}

      {user && (
        <form onSubmit={handleSaveProgression} className="space-y-6">
          {/* 1. 비식별 닉네임 / 모둠명 */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  1. 비식별 닉네임 또는 모둠명
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  예시: 1모둠-피아노, 3모둠-기타, 학생A (실명·학번 금지)
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span>내 코드 진행만 수정 가능</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {nickname.length}/{MAX_NICKNAME_LENGTH}자
                </span>
              </div>
            </div>

            <input
              id="music-student-nickname"
              type="text"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                setSaveMessage(null);
              }}
              maxLength={MAX_NICKNAME_LENGTH}
              placeholder="비식별 닉네임이나 모둠명을 입력하세요 (최대 20자)"
              className="w-full px-4 py-3 text-base text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-colors"
              disabled={loadingRecord}
            />
          </section>

          {/* 2. 조성 선택 및 마디별 코드 진행 만들기 */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  2. 조성 선택 및 마디별 코드 진행 만들기
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  조성을 고른 뒤 아래 마디를 클릭하고 원하는 코드 버튼을 눌러 채워보세요.
                </p>
              </div>
              <span className="text-xs sm:text-sm font-mono-tabular text-slate-600">
                채워진 마디 {filledMeasureCount} / {measures.length}
              </span>
            </div>

            {/* 조성 선택 버튼 및 음계 안내 */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">조성(Key) 선택</span>
                <span className="text-xs text-slate-500">
                  음계: <strong className="font-medium text-slate-700">{keyDef.scaleHint}</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {MUSIC_KEYS.map((k) => {
                  const isSelected = selectedKey === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => {
                        setSelectedKey(k.id);
                        setSaveMessage(null);
                      }}
                      className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border text-center transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {k.koreanName.split(' ')[0]} · {k.id}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 마디별 코드 슬롯 (악보 마디 카드) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  내 코드 진행 악보 마디 (클릭해서 입력할 마디 선택)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddMeasure}
                    disabled={measures.length >= MAX_MEASURES_COUNT}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    마디 추가
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveLastMeasure}
                    disabled={measures.length <= 2}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    마지막 마디 줄이기
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {measures.map((slot, idx) => {
                  const isActive = activeMeasureIdx === idx;
                  const current = slot || EMPTY_SLOT;
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveMeasureIdx(idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveMeasureIdx(idx);
                        }
                      }}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex flex-col justify-between min-h-[116px] ${
                        isActive
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono-tabular font-semibold text-slate-500">
                          {idx + 1}마디
                        </span>
                        {current.chord && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClearMeasure(idx);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="마디 비우기"
                            aria-label={`${idx + 1}마디 비우기`}
                          >
                            <Eraser className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {current.chord ? (
                        <div className="py-1 space-y-0.5">
                          <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 tracking-tight">
                              {current.chord}
                            </span>
                            <span className="text-xs font-mono-tabular font-semibold text-blue-700">
                              {current.degree}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 truncate">{current.notes}</p>
                        </div>
                      ) : (
                        <div className="py-3 text-xs text-slate-400">
                          {isActive ? '아래에서 코드를 선택하세요' : '비어 있음'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 자주 쓰는 다이아토닉 코드 버튼 + 구성음 힌트 */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {keyDef.koreanName} 다이아토닉 코드 버튼 ({activeMeasureIdx + 1}마디에 입력)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {keyDef.presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleApplyPreset(preset.indices)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3 h-3 text-blue-600" />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {keyDef.chords.map((c) => (
                  <button
                    key={c.chord}
                    type="button"
                    onClick={() => handleSelectDiatonicChord(c)}
                    className="p-3 rounded-lg bg-white border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-left transition-colors space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold text-slate-900">{c.chord}</span>
                      <span className="text-xs font-mono-tabular font-semibold text-blue-700">
                        {c.degree}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">{c.notes}</div>
                  </button>
                ))}
              </div>

              {/* 직접 코드 입력칸 */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customChordInput}
                  onChange={(e) => setCustomChordInput(e.target.value)}
                  maxLength={MAX_CHORD_LENGTH}
                  placeholder="직접 코드 입력 (예: Fmaj7, G7, Dm7)"
                  className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={handleApplyCustomChord}
                  className="px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {activeMeasureIdx + 1}마디에 직접 입력
                </button>
              </div>
            </div>
          </section>

          {/* 3. 진행 상태, 분위기/의도 한 줄 메모 및 저장 */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  3. 분위기 · 의도 한 줄 메모 및 제출 상태
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  왜 이 코드 진행을 골랐는지, 어떤 느낌의 곡인지 짧게 적어주세요.
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {memo.length}/{MAX_MEMO_LENGTH}자
              </span>
            </div>

            <input
              id="music-student-memo"
              type="text"
              value={memo}
              onChange={(e) => {
                setMemo(e.target.value);
                setSaveMessage(null);
              }}
              maxLength={MAX_MEMO_LENGTH}
              placeholder="예: 봄날 아침처럼 따뜻하고 희망찬 느낌으로 만들었어요."
              className="w-full px-4 py-3 text-sm sm:text-base text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-colors"
            />

            {/* 제출 / 작성 중 / 도움 요청 상태 선택 */}
            <div className="grid grid-cols-3 gap-2">
              {(['draft', 'submitted', 'help_needed'] as ProgressionStatus[]).map((opt) => {
                const selected = status === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setStatus(opt);
                      setSaveMessage(null);
                    }}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? PROGRESSION_STATUS_META[opt].buttonActiveClass
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt === 'help_needed' && <Hand className="w-4 h-4 shrink-0" />}
                    {opt === 'submitted' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{PROGRESSION_STATUS_META[opt].label}</span>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-800">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRetryTick((t) => t + 1);
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 font-medium bg-white border border-rose-200 rounded-md hover:bg-rose-100 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  다시 시도
                </button>
              </div>
            )}

            {saveMessage && (
              <div
                className={`p-3 rounded-lg border flex items-center gap-2 text-xs sm:text-sm ${
                  status === 'help_needed'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {status === 'help_needed' ? (
                  <Hand className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{saveMessage}</span>
              </div>
            )}

            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>
                  {existingRecord
                    ? `마지막 저장: ${new Date(existingRecord.updatedAtMs).toLocaleTimeString('ko-KR')}`
                    : '조성과 코드를 고른 뒤 저장 버튼을 눌러 주세요.'}
                </span>
                {existingRecord?.isPresented && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-blue-700">선생님 발표 체크 완료</span>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={saving || loadingRecord}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-base font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {saving ? '저장 중...' : '내 코드 진행 저장'}
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
