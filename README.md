# 실시간 음악 코드 진행 학습·공유 (Live Music Chord Progression Studio)

음악 수업에서 학생들이 조성과 코드 진행(예: `C - G - Am - F` / `I - V - vi - IV`)을 만들고 한 줄 메모와 함께 공유하면, 교사가 전체 학생·모둠의 진행 상황을 실시간으로 확인하고 발표와 피드백을 이끌 수 있는 교육용 웹 애플리케이션입니다.

- **주요 사용자**: 코딩 초보자 음악 교사, 음악 창작·화성학 실습에 참여하는 학생 및 모둠
- **기술 스택**: React, TypeScript, Tailwind CSS, Firebase Firestore & Authentication
- **2시간 실습 흐름 요약**:
  1. **1교시 (0~40분)**: 프로젝트 구조 확인, Firebase Firestore 자동 연동 및 연결 테스트 실행
  2. **2교시 (40~80분)**: 교사 화면에서 오늘의 수업 주제·추천 조성·코드 힌트 설정, 데모 학생 코드 카드로 대시보드 점검
  3. **3교시 (80~120분)**: 학생들과 링크를 공유해 모둠별 코드 진행 수집, 발표 체크 표시, 수업 종료 후 테스트 데이터 정리

---

## 1. 주요 기능

- **상단 통합 헤더**
  - 앱 제목, 현재 수업 과제 안내 문구, 추천 조성 표시
  - `학생 화면` / `교사 화면` 즉시 전환 버튼
  - `Firebase 연결 상태(연결됨 / 확인 필요)` 배지 및 쓰기·읽기·삭제 연결 점검 모달
- **학생 화면**
  - 실명·학번 입력 금지 안내 배너 및 **비식별 닉네임·모둠명** 입력 (최대 20자)
  - **조성 선택**(C, G, F, D Major / A, E Minor) 및 음계 안내
  - **마디별 코드 입력 UI**(기본 4마디, 최대 8마디): 자주 쓰는 다이아토닉 코드 버튼, 추천 프리셋, 직접 코드 입력 지원, 각 코드의 **로마숫자 디그리(`I`, `V`, `vi`, `IV`)** 및 **구성음 힌트(`도 · 미 · 솔`)** 표시
  - 코드 진행의 분위기·의도 한 줄 메모(최대 80자) 및 제출 상태(`작성 중` / `제출 완료` / `도움 요청`) 저장
  - 학생 본인의 세션(`ownerId == request.auth.uid`)만 수정 가능하도록 제한
- **교사 화면**
  - 교사 비밀번호 입력 게이트 (기본값 예시: `1234`, 접속 후 교사 전용 설정에서 변경 가능)
  - 전체 학생·모둠 코드 진행 카드 실시간 대시보드(`onSnapshot`) 및 제출/도움 요청/발표 현황 요약
  - 수업 주제·추천 조성·코드 힌트 문구 변경, 카드별 **발표 체크 표시** 토글, 데모 학생 추가 및 **테스트 데이터 정리(초기화)**

---

## 2. 파이어베이스 자동 설정 및 안 뜰 때 수동 연결법

### A. Google AI Studio 자동 연동 및 익명 로그인(Anonymous Auth) 켜기
1. Google AI Studio Build 환경에서 **Enable Firebase Firestore** 안내 팝업이 뜨면 약관에 동의하고 승인을 진행합니다.
2. 학생과 교사가 **Google 로그인 없이 바로 접속**하려면 **Firebase Console → Authentication → Sign-in method(로그인 방법)**에서 **익명(Anonymous)** 제공업체를 **사용 설정(Enable)**으로 켜 주세요.
3. 설정이 완료되면 루트 경로에 `firebase-applet-config.json` 및 `firestore.rules`가 생성되며, 상단 헤더의 상태 배지가 **Firebase: 연결됨**으로 표시됩니다.
4. 상단 헤더의 **연결 테스트** 버튼을 눌러 Google 로그인 없이도 `테스트 문서 쓰기 -> 읽기 -> 삭제`가 모두 성공하는지 바로 확인할 수 있습니다.

### B. 자동 설정 창이 안 뜨거나 연결 파일이 누락된 경우 (비상 복구 가이드)
만약 자동 연동 이후 설정값이 누락되거나 `.env` 또는 `firebase.js`(또는 `src/firebase.ts`) 연결이 정상 작동하지 않는다면, AI Studio 채팅창에 아래 문구를 그대로 입력해 즉시 복구하세요.

```text
metadata.json에 있는 파이어베이스 설정값들을 기반으로 .env 파일을 생성하고 firebase.js에 정상 연결해줘.
```

> **직접 `.env.local`을 작성할 경우**: 루트 경로의 `.env.example`을 복사해 `.env.local`을 만들고 `VITE_FIREBASE_*` 값을 채워 넣으면 `src/firebase.ts`가 환경변수를 우선 읽어 연결합니다.

---

## 3. 테마 설정 (Tailwind CSS 커스터마이징)

코딩 초보자 교사도 쉽게 색상, 글꼴, 조성 목록을 바꿀 수 있도록 파일 구조를 단순하게 구성했습니다.

- **전역 글꼴 및 배경색 (`src/index.css`)**:
  - 밝은 교실 환경(전자칠판·태블릿)에서 악보 마디와 코드 기호가 또렷하게 보이도록 `#f8fafc`(Slate 50) 배경과 `#0f172a` 텍스트를 사용합니다.
  - 한국어와 화성학 기호(로마숫자 디그리) 가독성을 위해 `Plus Jakarta Sans`, `Noto Sans KR`, `IBM Plex Mono`를 사용합니다.
- **조성 및 다이아토닉 코드표 추가·수정 (`src/musicTheory.ts`)**:
  - `MUSIC_KEYS` 배열에 새로운 조성(`Bb Major`, `D Minor` 등)이나 코드별 구성음 힌트를 추가할 수 있습니다.
- **상태 색상 및 라벨 수정 (`src/types.ts`)**:
  - `PROGRESSION_STATUS_META`에서 `작성 중`, `제출 완료`, `도움 요청` 버튼의 색상과 라벨을 한 곳에서 변경할 수 있습니다.

---

## 4. 데이터 보안 규칙

이 앱은 **개인정보 비저장 원칙**과 **Firestore 보안 규칙(Eight Pillars)**을 기준으로 설계되었습니다.

- **개인정보 비저장 원칙**:
  - 실제 학생 이름, 학번, 전화번호, 이메일, 성적 등 민감 정보는 Firestore에 저장하지 않습니다.
  - 학생 화면 상단에 비식별 닉네임·모둠명 사용 주의 문구를 상시 노출합니다.
- **자동 익명 세션 보호 및 입력값 검증 (`src/types.ts` & `firestore.rules`)**:
  - 별도 Google 로그인 화면 없이 앱 접속 시 **Firebase 익명 인증(`signInAnonymously`)** 세션을 자동 발급하여 `request.auth != null` 상태를 보장하고, 미인증 외부 요청을 차단합니다.
  - 입력 길이 및 형식 제한:
    - 닉네임: `1 ~ 20자` (빈 값 및 공백만 있는 입력 차단)
    - 코드 진행: `1 ~ 8마디` (비어 있는 코드 진행 저장 차단, 코드명 최대 `16자`)
    - 분위기/의도 메모: `0 ~ 80자`
    - 수업 제목: `1 ~ 60자`, 안내 문구 및 힌트 문구: `0 ~ 120자`
    - 허용된 키 외 임의 필드 추가(Shadow Field Injection) 전면 차단
- **Firestore 보안 규칙 (`firestore.rules`) 요약**:
  - 기본 정책은 전체 거부(`allow read, write: if false;`)입니다.
  - `chordProgressions`: 익명 세션 학생은 자신의 `ownerId == request.auth.uid` 문서만 생성·수정·삭제할 수 있고, 교사 보드(`classroomId == 'music_main'`)에서 실시간 조회가 가능합니다. `isPresented`(발표 체크)는 교사 관리자(`isAdmin()`)만 변경할 수 있습니다.
  - `classrooms/music_main`: 익명 세션 참여자가 읽을 수 있지만, 수업 공지/추천 조성 수정은 선택적 Google 교사 관리자(`isAdmin()`)에게만 허용됩니다.
  - `classrooms/music_main/private/settings`: 교사 비밀번호 설정 문서로, 교사 관리자(`isAdmin()`)만 읽고 쓸 수 있습니다.
  - `connectionChecks`: 연결 점검용 임시 문서는 생성한 본인만 읽고 삭제할 수 있습니다.

> **권장 사항**: 수업을 학교 전체나 외부에 넓게 공유하기 전에는 `firestore.rules`의 관리자 이메일 및 권한 조건을 수업 환경에 맞게 한 번 더 점검하고 강화해 주세요.

---

## 5. GitHub 커밋 및 Vercel 배포 가이드

1. `.env.example`을 복사해 `.env.local`을 작성합니다(`.gitignore`의 `.env*` 규칙으로 GitHub에 올라가지 않습니다).
2. GitHub 저장소에 커밋 및 푸시한 뒤 [Vercel](https://vercel.com)에서 **Import Project**로 연결합니다. (Framework: `Vite`, Build Command: `npm run build`, Output Directory: `dist`)
3. Vercel **Environment Variables**에 아래 7개 변수 이름을 복사해 Firebase 웹 앱 설정값을 등록합니다:
   ```text
   VITE_FIREBASE_API_KEY
   VITE_FIREBASE_AUTH_DOMAIN
   VITE_FIREBASE_PROJECT_ID
   VITE_FIREBASE_STORAGE_BUCKET
   VITE_FIREBASE_MESSAGING_SENDER_ID
   VITE_FIREBASE_APP_ID
   VITE_FIREBASE_DATABASE_ID
   ```
4. 배포 완료 후 **Firebase Console > Authentication > Sign-in method**에서 **익명(Anonymous)** 제공업체를 켜고, 교사 관리자 Google 인증을 사용할 경우 **Settings > Authorized domains**에 Vercel 배포 도메인(`*.vercel.app`)을 추가해 주세요.
