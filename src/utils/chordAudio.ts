/**
 * 음악 수업용 Web Audio 코드(화음) 미리듣기 유틸리티
 * 외부 음원 파일 없이 브라우저 내장 신디사이저로 기본 코드와 4마디 진행 소리를 재생합니다.
 */

export interface ChordInfo {
  name: string;
  label: string;
  notesText: string;
  frequencies: number[];
}

// 교실에서 자주 쓰는 기본 코드 주파수 (Hz)
export const CLASSROOM_CHORDS: ChordInfo[] = [
  {
    name: 'C',
    label: 'C 코드',
    notesText: '도 · 미 · 솔',
    frequencies: [261.63, 329.63, 392.0],
  },
  {
    name: 'G',
    label: 'G 코드',
    notesText: '솔 · 시 · 레',
    frequencies: [196.0, 246.94, 293.66],
  },
  {
    name: 'Am',
    label: 'Am 코드',
    notesText: '라 · 도 · 미',
    frequencies: [220.0, 261.63, 329.63],
  },
  {
    name: 'F',
    label: 'F 코드',
    notesText: '파 · 라 · 도',
    frequencies: [174.61, 220.0, 261.63],
  },
  {
    name: 'Dm',
    label: 'Dm 코드',
    notesText: '레 · 파 · 라',
    frequencies: [293.66, 349.23, 440.0],
  },
  {
    name: 'Em',
    label: 'Em 코드',
    notesText: '미 · 솔 · 시',
    frequencies: [329.63, 392.0, 493.88],
  },
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * 단일 코드(3화음)를 부드러운 건반 음색으로 재생합니다.
 */
export function playChord(frequencies: number[], durationSec = 1.1) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
  masterGain.connect(ctx.destination);

  frequencies.forEach((freq) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  });
}
