/**
 * 실시간 음악 코드 진행 학습·공유 웹앱의 공통 타입 및 입력 제한 상수
 * firebase-blueprint.json 및 firestore.rules와 동일한 제한 값을 사용합니다.
 */

export type ProgressionStatus = 'draft' | 'submitted' | 'help_needed';

export type ViewMode = 'student' | 'teacher';

export interface ChordSlot {
  chord: string; // 예: "C", "Am", "G7"
  degree: string; // 예: "I", "vi", "V7"
  notes: string; // 예: "도 · 미 · 솔"
}

export interface MusicClassroomData {
  title: string;
  announcement: string;
  recommendedKey: string;
  hintText: string;
}

export interface StudentProgressionData {
  id: string; // Firestore 문서 ID
  ownerId: string; // 작성자 Firebase Auth UID
  nickname: string; // 비식별 닉네임 또는 모둠명
  selectedKey: string; // 선택한 조성 (예: "C Major")
  chords: ChordSlot[]; // 마디별 코드 목록 (1~8마디)
  status: ProgressionStatus; // 작성 중 / 제출 완료 / 도움 요청
  memo: string; // 분위기/의도 한 줄 메모 (최대 80자)
  isPresented: boolean; // 교사 발표 체크 여부
  isDemo: boolean; // 교사용 데모 데이터 여부
  updatedAtMs: number;
}

export interface ConnectionCheckStep {
  label: string;
  status: 'idle' | 'running' | 'success' | 'error';
  detail?: string;
}

// 입력 길이 제한 상수 (firestore.rules 검증 규칙과 일치)
export const MAX_NICKNAME_LENGTH = 20;
export const MAX_MEMO_LENGTH = 80;
export const MAX_CHORD_LENGTH = 16;
export const MAX_MEASURES_COUNT = 8;
export const DEFAULT_MEASURES_COUNT = 4;
export const MAX_CLASSROOM_TITLE_LENGTH = 60;
export const MAX_ANNOUNCEMENT_LENGTH = 120;
export const MAX_HINT_TEXT_LENGTH = 120;
export const MIN_TEACHER_PIN_LENGTH = 4;
export const MAX_TEACHER_PIN_LENGTH = 20;
export const DEFAULT_TEACHER_PIN = '1234';

// 기본 음악 수업 안내 데이터
export const DEFAULT_MUSIC_CLASSROOM: MusicClassroomData = {
  title: '실시간 음악 코드 진행 학습·공유',
  announcement: '조성을 고른 뒤 4마디 코드 진행을 만들고, 곡의 분위기와 의도를 한 줄로 적어 보세요.',
  recommendedKey: 'C Major',
  hintText: '추천 진행: I - V - vi - IV (C - G - Am - F) · 각 코드 아래의 구성음 힌트를 참고하세요.',
};

// 학생 제출 상태별 한국어 라벨 및 색상 스타일 (아이콘과 텍스트를 함께 표시)
export const PROGRESSION_STATUS_META: Record<
  ProgressionStatus,
  {
    label: string;
    shortLabel: string;
    buttonActiveClass: string;
    textColorClass: string;
    surfaceClass: string;
  }
> = {
  draft: {
    label: '작성 중',
    shortLabel: '작성 중',
    buttonActiveClass: 'bg-slate-800 text-white border-slate-800',
    textColorClass: 'text-slate-600',
    surfaceClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  submitted: {
    label: '제출 완료',
    shortLabel: '제출 완료',
    buttonActiveClass: 'bg-emerald-600 text-white border-emerald-600',
    textColorClass: 'text-emerald-700',
    surfaceClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  help_needed: {
    label: '도움 요청',
    shortLabel: '도움 요청',
    buttonActiveClass: 'bg-rose-600 text-white border-rose-600',
    textColorClass: 'text-rose-700',
    surfaceClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

export const MANUAL_RECOVERY_PROMPT =
  'metadata.json에 있는 파이어베이스 설정값들을 기반으로 .env 파일을 생성하고 firebase.js에 정상 연결해줘.';
