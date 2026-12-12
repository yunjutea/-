/**
 * 비로그인 교실 참여를 위한 로컬 세션 ID 및 교사 PIN SHA-256 해시 유틸리티
 * 개인정보(이름, 이메일, 학번)를 저장하지 않고 브라우저별 고유 식별자만 사용합니다.
 */

const SESSION_STORAGE_KEY = 'music_classroom_session_id';

/**
 * 현재 브라우저의 비식별 세션 ID를 가져오거나 새로 생성합니다.
 */
export function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
  } catch {
    // localStorage 접근 불가 환경 대비
  }

  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

  const newId = `sess_${randomPart}`;
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, newId);
  } catch {
    // 무시
  }
  return newId;
}

/**
 * 교사 비밀번호를 평문 대신 SHA-256 해시(64자리 hex)로 변환합니다.
 */
export async function hashTeacherPin(pin: string): Promise<string> {
  const input = `music-class-pin:${pin.trim()}`;
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
