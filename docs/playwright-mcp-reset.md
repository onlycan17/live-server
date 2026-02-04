# Playwright MCP 재설치 가이드

Playwright MCP가 꼬였을 때는 “전원 껐다 켜기”처럼 **지우고 다시 설치**하는 게 가장 빠릅니다.

## 준비 체크리스트

"차를 정비소에 넣기 전 엔진을 식히는" 단계입니다.

1. 실행 중인 서버/테스트를 모두 끕니다.
2. 인터넷이 외부 다운로드를 허용하는지 확인합니다.
3. Node 버전은 프로젝트 기준으로 맞춥니다(예: `node -v`).
4. 카메라 테스트가 필요 없으면 `?camera=fake`를 사용할 계획을 세웁니다.

## 재설치 순서(상세)

1. 의존성을 깨끗하게 비우기
   - `rm -rf node_modules`
   - `rm -f package-lock.json` (문제 재현이 안 될 때만)
2. 잠금 파일 기준 설치
   - `npm ci` (네트워크 차단이면 실패할 수 있습니다)
3. 브라우저 바이너리 설치
   - `npx playwright install`
4. 설치 상태 확인
   - `npx playwright --version`
   - `ls ~/Library/Caches/ms-playwright` (macOS 예시)

## 실행 순서(서버 + 테스트)

1. 서버 빌드/실행
   - `npm run build`
   - `npm start`
2. Playwright 테스트 실행
   - `PLAYWRIGHT_BASE_URL=http://localhost:3001 npm run test:playwright`

## 원클릭 실행

"스위치 한 번에 켜기"처럼 쓰는 방법입니다.

- `npm run test:playwright:full`
- 내부에서 서버를 켜고 준비 완료까지 기다린 뒤 테스트를 돌립니다.
- 기본 주소는 `http://127.0.0.1:3001`이며, `HOST`/`PORT`로 변경합니다.
- 예시: `HOST=127.0.0.1 PORT=3100 npm run test:playwright:full`
- 서버가 안 켜지면 `/tmp/playwright-server.log`를 확인합니다.

## 자주 생기는 문제

- **브라우저 실행이 실패**: 샌드박스/권한 제한일 가능성이 큽니다.
- **네트워크 제한**: 회사/보안 환경에서는 설치가 막힐 수 있습니다.
- **캐시 꼬임**: `npm cache clean --force` 후 재설치합니다.
- **카메라 권한 오류**: 브라우저 설정에서 카메라 접근을 허용합니다.

## 크래시 대응 체크리스트

"포장만 뜯고 등록 안 된 앱"이 바로 종료될 때 쓰는 절차입니다.

1. Playwright 캐시 정리
   - `rm -rf ~/Library/Caches/ms-playwright`
2. 브라우저 다시 받기
   - `npx playwright install`
3. 앱 등록(한 번 직접 실행)
   - `open -a "Google Chrome for Testing"`
4. 그래도 실패하면 시스템 Chrome으로 우회
   - `PLAYWRIGHT_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run test:playwright`

## 실패 로그 모으기

"정비 기록을 남겨 고장 원인을 추적"하는 단계입니다.

1. 브라우저 로그 활성화
   - `DEBUG=pw:browser* npm run test:playwright`
2. 상세 실행 기록(Trace) 저장
   - `npx playwright test --trace on`
   - 결과는 `test-results/**/trace.zip`에 저장됩니다.
3. 그래도 모호하면 디버그 모드
   - `PWDEBUG=1 npm run test:playwright`

## 원인 후보 체크리스트(우선순위)

"고장 원인을 좁혀가는 체크포인트"입니다.

1. 샌드박스/권한 차단
   - 증상: `sandbox denied exec error`, 시작 직후 종료.
   - 대응: 권한이 열린 환경에서 실행하거나 CI/로컬에서 재시도.
2. macOS 앱 등록(게이트키퍼) 문제
   - 증상: `HIServices`에서 `abort()`.
   - 대응: `open -a "Google Chrome for Testing"`으로 한 번 직접 실행.
   - 선택 대응: `xattr -dr com.apple.quarantine ~/Library/Caches/ms-playwright`
3. 브라우저 바이너리 손상/버전 불일치
   - 대응: `npx playwright install` 재설치 후 시스템 Chrome 우회.
   - 우회 실행: `PLAYWRIGHT_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run test:playwright`

## 자주 생기는 문제

- **브라우저 실행이 실패**: 샌드박스나 권한이 막힌 경우가 많습니다.
- **네트워크 제한**: 회사/보안 환경에서는 설치가 막힐 수 있습니다.
- **캐시 꼬임**: `npm cache clean --force` 후 재설치를 고려합니다.

## 참고

- 실제 카메라 테스트가 부담되면 `?camera=fake`로 가짜 카메라를 사용할 수 있습니다.
- 브라우저 위치가 다르면 `PLAYWRIGHT_EXECUTABLE_PATH`로 경로를 지정하세요.
