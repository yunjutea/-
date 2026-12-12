import type { ChordSlot } from './types';

export interface KeyDefinition {
  id: string;
  koreanName: string;
  scaleHint: string;
  chords: ChordSlot[];
  presets: {
    label: string;
    degrees: string;
    indices: number[]; // chords 배열에서의 인덱스 4개
  }[];
}

/**
 * 수업에서 자주 사용하는 조성별 다이아토닉 코드 및 구성음 힌트 사전
 * 초보자 교사도 쉽게 조성을 추가하거나 힌트 문구를 수정할 수 있습니다.
 */
export const MUSIC_KEYS: KeyDefinition[] = [
  {
    id: 'C Major',
    koreanName: '다장조 (C Major)',
    scaleHint: '도 · 레 · 미 · 파 · 솔 · 라 · 시',
    chords: [
      { chord: 'C', degree: 'I', notes: '도 · 미 · 솔' },
      { chord: 'Dm', degree: 'ii', notes: '레 · 파 · 라' },
      { chord: 'Em', degree: 'iii', notes: '미 · 솔 · 시' },
      { chord: 'F', degree: 'IV', notes: '파 · 라 · 도' },
      { chord: 'G', degree: 'V', notes: '솔 · 시 · 레' },
      { chord: 'Am', degree: 'vi', notes: '라 · 도 · 미' },
      { chord: 'Bdim', degree: 'vii°', notes: '시 · 레 · 파' },
      { chord: 'G7', degree: 'V7', notes: '솔 · 시 · 레 · 파' },
    ],
    presets: [
      { label: '대중가요 기본 (I-V-vi-IV)', degrees: 'I - V - vi - IV', indices: [0, 4, 5, 3] },
      { label: '부드러운 진행 (vi-IV-I-V)', degrees: 'vi - IV - I - V', indices: [5, 3, 0, 4] },
      { label: '정통 마침 (I-IV-V7-I)', degrees: 'I - IV - V7 - I', indices: [0, 3, 7, 0] },
    ],
  },
  {
    id: 'G Major',
    koreanName: '사장조 (G Major)',
    scaleHint: '솔 · 라 · 시 · 도 · 레 · 미 · 파#',
    chords: [
      { chord: 'G', degree: 'I', notes: '솔 · 시 · 레' },
      { chord: 'Am', degree: 'ii', notes: '라 · 도 · 미' },
      { chord: 'Bm', degree: 'iii', notes: '시 · 레 · 파#' },
      { chord: 'C', degree: 'IV', notes: '도 · 미 · 솔' },
      { chord: 'D', degree: 'V', notes: '레 · 파# · 라' },
      { chord: 'Em', degree: 'vi', notes: '미 · 솔 · 시' },
      { chord: 'F#dim', degree: 'vii°', notes: '파# · 라 · 도' },
      { chord: 'D7', degree: 'V7', notes: '레 · 파# · 라 · 도' },
    ],
    presets: [
      { label: '밝은 진행 (I-V-vi-IV)', degrees: 'I - V - vi - IV', indices: [0, 4, 5, 3] },
      { label: '포크 진행 (I-IV-V-I)', degrees: 'I - IV - V - I', indices: [0, 3, 4, 0] },
    ],
  },
  {
    id: 'F Major',
    koreanName: '바장조 (F Major)',
    scaleHint: '파 · 솔 · 라 · 시b · 도 · 레 · 미',
    chords: [
      { chord: 'F', degree: 'I', notes: '파 · 라 · 도' },
      { chord: 'Gm', degree: 'ii', notes: '솔 · 시b · 레' },
      { chord: 'Am', degree: 'iii', notes: '라 · 도 · 미' },
      { chord: 'Bb', degree: 'IV', notes: '시b · 레 · 파' },
      { chord: 'C', degree: 'V', notes: '도 · 미 · 솔' },
      { chord: 'Dm', degree: 'vi', notes: '레 · 파 · 라' },
      { chord: 'Edim', degree: 'vii°', notes: '미 · 솔 · 시b' },
      { chord: 'C7', degree: 'V7', notes: '도 · 미 · 솔 · 시b' },
    ],
    presets: [
      { label: '따뜻한 진행 (I-V-vi-IV)', degrees: 'I - V - vi - IV', indices: [0, 4, 5, 3] },
      { label: '서정적 진행 (I-vi-ii-V7)', degrees: 'I - vi - ii - V7', indices: [0, 5, 1, 7] },
    ],
  },
  {
    id: 'D Major',
    koreanName: '라장조 (D Major)',
    scaleHint: '레 · 미 · 파# · 솔 · 라 · 시 · 도#',
    chords: [
      { chord: 'D', degree: 'I', notes: '레 · 파# · 라' },
      { chord: 'Em', degree: 'ii', notes: '미 · 솔 · 시' },
      { chord: 'F#m', degree: 'iii', notes: '파# · 라 · 도#' },
      { chord: 'G', degree: 'IV', notes: '솔 · 시 · 레' },
      { chord: 'A', degree: 'V', notes: '라 · 도# · 미' },
      { chord: 'Bm', degree: 'vi', notes: '시 · 레 · 파#' },
      { chord: 'C#dim', degree: 'vii°', notes: '도# · 미 · 솔' },
      { chord: 'A7', degree: 'V7', notes: '라 · 도# · 미 · 솔' },
    ],
    presets: [
      { label: '캐논 변주 (I-V-vi-iii)', degrees: 'I - V - vi - iii', indices: [0, 4, 5, 2] },
      { label: '경쾌한 진행 (I-IV-V-I)', degrees: 'I - IV - V - I', indices: [0, 3, 4, 0] },
    ],
  },
  {
    id: 'A Minor',
    koreanName: '가단조 (A Minor)',
    scaleHint: '라 · 시 · 도 · 레 · 미 · 파 · 솔',
    chords: [
      { chord: 'Am', degree: 'i', notes: '라 · 도 · 미' },
      { chord: 'Bdim', degree: 'ii°', notes: '시 · 레 · 파' },
      { chord: 'C', degree: 'III', notes: '도 · 미 · 솔' },
      { chord: 'Dm', degree: 'iv', notes: '레 · 파 · 라' },
      { chord: 'Em', degree: 'v', notes: '미 · 솔 · 시' },
      { chord: 'E7', degree: 'V7', notes: '미 · 솔# · 시 · 레' },
      { chord: 'F', degree: 'VI', notes: '파 · 라 · 도' },
      { chord: 'G', degree: 'VII', notes: '솔 · 시 · 레' },
    ],
    presets: [
      { label: '단조 기본 (i-VI-III-VII)', degrees: 'i - VI - III - VII', indices: [0, 6, 2, 7] },
      { label: '긴장감 마침 (i-iv-V7-i)', degrees: 'i - iv - V7 - i', indices: [0, 3, 5, 0] },
    ],
  },
  {
    id: 'E Minor',
    koreanName: '마단조 (E Minor)',
    scaleHint: '미 · 파# · 솔 · 라 · 시 · 도 · 레',
    chords: [
      { chord: 'Em', degree: 'i', notes: '미 · 솔 · 시' },
      { chord: 'F#dim', degree: 'ii°', notes: '파# · 라 · 도' },
      { chord: 'G', degree: 'III', notes: '솔 · 시 · 레' },
      { chord: 'Am', degree: 'iv', notes: '라 · 도 · 미' },
      { chord: 'Bm', degree: 'v', notes: '시 · 레 · 파#' },
      { chord: 'B7', degree: 'V7', notes: '시 · 레# · 파# · 라' },
      { chord: 'C', degree: 'VI', notes: '도 · 미 · 솔' },
      { chord: 'D', degree: 'VII', notes: '레 · 파# · 라' },
    ],
    presets: [
      { label: '감성 단조 (i-VI-III-VII)', degrees: 'i - VI - III - VII', indices: [0, 6, 2, 7] },
      { label: '안정적 단조 (i-iv-V7-i)', degrees: 'i - iv - V7 - i', indices: [0, 3, 5, 0] },
    ],
  },
];

export function getKeyDefinition(keyId: string): KeyDefinition {
  return MUSIC_KEYS.find((k) => k.id === keyId) || MUSIC_KEYS[0];
}

/**
 * 직접 입력한 코드명도 현재 조성의 다이아토닉 코드표와 일치하면 디그리와 구성음을 자동으로 붙여줍니다.
 */
export function resolveChordSlot(keyId: string, rawChord: string): ChordSlot {
  const trimmed = rawChord.trim();
  const keyDef = getKeyDefinition(keyId);
  const matched = keyDef.chords.find(
    (c) => c.chord.toLowerCase() === trimmed.toLowerCase()
  );
  if (matched) {
    return matched;
  }
  return {
    chord: trimmed,
    degree: '직접입력',
    notes: '직접 입력 코드',
  };
}
