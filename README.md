# 보금자리 · 우리 가족 육아 수첩 (PWA)

육아 가정을 위한 모바일 우선 올인원 아기 기록 및 가족 관리 웹앱입니다.
Vite + React + Tailwind CSS로 제작되었으며, **라이트/다크 모드**, **6자리 초대 코드 기반 부부 실시간 연동(Firebase)**, **GitHub Pages 자동 배포**를 지원합니다.

## 주요 기능

- **인증 & 가족 격리**: Google 로그인 + `families/{familyId}` 단위 데이터 완전 분리
- **6자리 초대 코드**: 혼동 문자(`0, O, 1, I, L`) 제외, 24시간 유효, `?invite=코드` 링크 자동 입력, 재발급 시 기존 코드 삭제
- **홈 대시보드 & 마일스톤**: 생후 `D+일`·개월 수 계산, 마지막 수유 경과 시간, 평균 수유 간격, 오늘 총 수유/응가 요약, 발달 마일스톤
- **수유 & 배변 기록**: 좌/우 모유 실시간 타이머 및 수동 입력, 분유, 응가 즉시 기록, 직전 수유 간격 자동 계산 타임라인
- **원버튼 음성/텍스트 퀵 입력**: 하단 플로팅 마이크(Web Speech API `ko-KR`) + 자연어 파서(`src/services/voiceParser.js`) + 3초 확인/수정/취소 토스트
- **가족 캘린더**: 월간 달력 뷰, 구성원 컬러 태그 필터, 수동/음성 일정 등록
- **예방접종 & 영유아 건강검진**: 대한민국 국가필수예방접종표·영유아 건강검진(1~8차) 기준 D-Day 자동 계산 및 완료 체크
- **추억 앨범**: 이미지 압축 업로드(`families/{familyId}/albums/{photoId}.jpg`), 날짜별 갤러리 타임라인, 라이트박스

## 로컬 실행 방법

```powershell
# 의존성 설치
npm.cmd install

# 개발 서버 실행
npm.cmd run dev

# 스모크 테스트
npm.cmd test

# 프로덕션 빌드
npm.cmd run build
```

> Windows PowerShell 실행 정책상 `npm` 대신 `npm.cmd` 사용을 권장합니다.

## Firebase 연동 방법

1. [Firebase 콘솔](https://console.firebase.google.com/)에서 프로젝트 생성 후 **웹 앱(`</>`)** 등록
2. `.env.example`을 복사해 `.env` 파일을 만들고 6개 환경변수(`VITE_FIREBASE_*`) 입력
3. **Authentication** → Google 로그인 활성화, **Settings > 승인된 도메인**에 `dkswnsgud808.github.io` 추가
4. **Firestore Database** 생성(`asia-northeast3` 권장) 후 `firestore.rules` 붙여넣고 게시
5. **Storage** 생성 후 `storage.rules` 붙여넣고 게시

*(Firebase CLI 사용 시 `firebase.json`이 준비되어 있어 `firebase deploy --only firestore:rules,storage`로 규칙 배포가 가능합니다.)*

## GitHub Pages 자동 배포

1. GitHub 저장소 **Settings > Pages > Source**를 **`GitHub Actions`**로 변경
2. **Settings > Secrets and variables > Actions**에 아래 6개 Secrets 추가:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. `main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 자동 테스트·빌드·배포합니다.
