# AGENTS.md (Agent Instructions)

이 문서는 이 저장소에서 일하는 에이전트(자동 코딩 도구 포함)가 “같은 도구함/같은 규칙”으로 움직이도록 만드는 작업 지침서입니다.

## 1) 빠른 실행(명령 모음)

### 개발/빌드/실행

- 개발 서버: `npm run dev` (nodemon + ts-node, 진입점 `src/index.ts`)
- 빌드: `npm run build` (tsc -> `dist/`)
- 프로덕션 실행: `npm start` (`node dist/index.js`)

### 코드 품질(항상 같이 돌리기)

- 포맷: `npm run format`
- 포맷 체크(쓰기 없음): `npm run format:check`
- 린트: `npm run lint` (대상: `src/**/*.ts`, `tests/**/*.ts`, 경고 0개 허용)
- 타입체크: `npm test` (`tsc --noEmit`)
  - 주의: `tsconfig.json`이 `tests/`를 제외하므로 `npm test`는 기본적으로 `src/`만 검사합니다.

### Playwright(E2E)

- E2E 전체: `npm run test:playwright`
- 서버까지 자동(원클릭): `npm run test:playwright:full` (내부에서 `npm run build` + `npm start` + 대기 + 테스트)

## 2) “단일 실행” 레시피(특히 단일 테스트)

### 단일 Playwright spec 실행

- 파일 1개: `npm run test:playwright -- tests/playwright/streaming.spec.ts`
- 테스트 이름 필터: `npm run test:playwright -- -g "방송자"`
- 디버그 모드: `PWDEBUG=1 npm run test:playwright -- tests/playwright/streaming.spec.ts`
- 브라우저 로그(더 자세히): `DEBUG=pw:browser* npm run test:playwright -- tests/playwright/streaming.spec.ts`

### 단일 파일만 포맷/린트

- 포맷 1개: `npx prettier --write src/server/index.ts`
- 린트 1개: `npx eslint src/server/index.ts --max-warnings=0`

### “단일 타입체크”

- 이 저장소는 `tsc --noEmit`가 프로젝트 단위로 돌아가며, 특정 파일만 ‘정확히’ 타입체크하는 별도 스크립트는 없습니다.
- 대신 변경 범위를 좁히려면 `npm run lint`(파일 단위) + `npm test`(프로젝트 단위) 조합을 씁니다.

## 3) 환경 변수(“스위치/다이얼” 목록)

기본 값/예시는 `.env.example`을 기준으로 합니다. 실제 비밀값은 `.env`에만 두고 커밋하지 않습니다.

### 서버 기본

- `PORT` (기본 3000, 숫자 아니면 즉시 실패) (`src/index.ts`)
- `HOST` (기본 localhost) (`src/index.ts`)
- `WS_PATH` (기본 `/ws`) (`src/server/index.ts`)
- `CORS_ORIGIN` (쉼표로 여러 개, 기본 `http://localhost:5173`) (`src/server/index.ts`)
- `JWT_SECRET` (없으면 코드에서 기본값을 사용하지만, 운영 환경에서는 반드시 설정 권장) (`src/server/index.ts`)

### mediasoup / 네트워크

- `ANNOUNCED_IP` (NAT 환경에서 외부에 광고할 IP) (`src/services/MediasoupService.ts`, `src/services/WebRtcHandler.ts`)
- `MEDIASOUP_WORKER_COUNT`, `MEDIASOUP_LOG_LEVEL`는 `.env.example`에 있으나, 현재 코드는 `new MediasoupService(1)`처럼 일부 값이 하드코딩되어 있습니다. (환경 변수로 연결할 땐 구현 확인/추가 필요)
- `.env.example`에 있는 `STUN_SERVERS`, `TURN_*`는 “운영용 설계”에 가깝고, 실제 사용 여부는 구현을 확인해야 합니다.

### 녹화(Recording)

- `.env.example`의 `RECORDING_ENABLED`, `RECORDING_DIR`, `RECORDING_FORMAT`은 기본 설정 후보입니다.
- 현재 `RecordingService`는 코드 기본값(예: `./recordings`, `mp4`)을 사용하며, 환경 변수로 직접 주입되는 흐름은 구현을 확인해야 합니다.

### 로깅(커스텀 Logger)

- `NODE_ENV` (development/staging/production) (`src/utils/LoggingConfig.ts`)
- `LOG_LEVEL`, `LOG_ENABLE_CONSOLE`, `LOG_ENABLE_FILE`, `LOG_FILE_PATH`, `LOG_MAX_FILE_SIZE`, `LOG_MAX_FILES` 등 (`src/utils/LoggingConfig.ts`)

### Playwright

- `PLAYWRIGHT_BASE_URL` (기본 `http://localhost:3000`, 없으면 `scripts/run-playwright.sh`가 자동으로 서버를 띄우며 설정)
- `PLAYWRIGHT_EXECUTABLE_PATH` (브라우저 바이너리 경로 지정) (`playwright.config.ts`)

## 4) 프로젝트 구조(“작업대와 서랍”)

- `src/index.ts`: 환경 변수 로드 + 서버 부팅(진입점)
- `src/server/index.ts`: Fastify 서버 구성(CORS, static, health, WS server)
- `src/services/*`: 비즈니스 로직(방/인증/WS/mediasoup/WebRTC)
- `src/utils/*`: 로깅/에러 처리/유틸
- `src/types/index.ts`: 공용 타입 모음(일부 `any` 포함, 점진적으로 개선 가능)
- `public/`: 브라우저 테스트용 화면/스크립트
- `tests/playwright/`: E2E 시나리오
- `docs/`: 운영/테스트/설계 메모(예: `DESIGN.md`, `docs/playwright-*.md`)

## 5) 코드 스타일(“같은 손글씨” 규칙)

### 포맷(자동 기준)

- Prettier 기준: `printWidth=100`, `tabWidth=2`, `semi=true`, `trailingComma=all`, `singleQuote=false` (`.prettierrc`)
- 무시 대상: `dist/`, `node_modules/`, `package-lock.json` (`.prettierignore`)

### 린트(자동 기준)

- ESLint: `eslint:recommended` + `@typescript-eslint/recommended` (`.eslintrc.cjs`)
- `@typescript-eslint/no-explicit-any`는 꺼져 있어 `any`가 금지되지 않습니다.
- 무시 대상: `dist/`, `node_modules/` (`.eslintignore`)

### import 규칙

- 기본은 ES import 문법 사용(예: `import fastify from "fastify";`).
- 순서 권장(강제 규칙은 아님): Node 내장 -> 외부 패키지 -> 내부 모듈(`src/*`) -> 상대 경로.
- `tsconfig.json`에 `@/*` 경로 별칭이 준비되어 있으니( `baseUrl=./src` ) 필요하면 사용합니다.

### 네이밍

- 파일/클래스: `PascalCase` (예: `WebSocketHandler.ts`, `RoomService`)
- 함수/변수: `camelCase`
- 불리언: `is*`, `has*`, `can*` 같은 접두어 권장
- 상수: `UPPER_SNAKE_CASE`

### 타입/데이터

- `tsconfig.json`은 `strict: true`이며, 새 코드는 가능한 한 구체적인 타입을 붙입니다.
- 외부/브라우저 컨텍스트(Playwright의 `page.evaluate`)처럼 타입 시스템이 닿지 않는 곳은 최소한의 타입 완화/주석을 사용합니다.
- 공용 타입은 `src/types/index.ts`에 모아 “한 군데에서 정의, 여러 군데에서 사용” 흐름을 유지합니다.

### 에러 처리(“고장 나면 어디가 고장인지 바로 보이게”)

- 입력 검증은 빠르게(예: `PORT` 검증처럼 초기에 fail-fast) (`src/index.ts`)
- 실패를 표현할 때 패턴을 통일합니다.
  - 단순 실패: `null`/`undefined`/`false` 반환 (예: `AuthService.verifyToken`, `RoomService.joinRoom`)
  - 재시도/구조화가 필요한 흐름: `ErrorHandler` + `withRetry` 사용 (`src/utils/ErrorHandler.ts`)
- 로그에 “누가/어디서/무슨 방에서”가 남도록 `userId`, `roomId`, `operation` 같은 메타데이터를 같이 담습니다.

### 로깅(“블랙박스”)

- HTTP/Fastify는 내장 logger(pino) 사용 (`src/server/index.ts`)
- WS/서비스 로직은 커스텀 `Logger`를 우선 사용하고(`src/utils/Logger.ts`), 디버그용 `console.*`는 필요 최소로 유지합니다.
- 로깅 설정은 `src/utils/LoggingConfig.ts` + 환경 변수로 조절합니다.

## 6) 테스트 가이드(“리허설 무대”)

- E2E 기본 베이스 URL: `process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"` (`tests/playwright/*.spec.ts`)
- 가짜 카메라: 방송자 페이지에 `?camera=fake`를 붙여 사용 (`docs/playwright-streaming-test.md`)
- 원클릭 실행은 서버 로그를 `/tmp/playwright-server.log`에 남깁니다 (`scripts/run-playwright.sh`).

## 7) Cursor/Copilot 규칙

- Cursor 규칙 파일(`.cursor/rules/`, `.cursorrules`) 없음.
- Copilot 지침(`.github/copilot-instructions.md`) 없음.

## 8) 변경 전 체크리스트(“출발 전 안전벨트”)

- 파일을 바꿨으면: `npm run format` -> `npm run lint` -> `npm test`
- E2E 변경이면 추가로: `npm run test:playwright` (또는 `npm run test:playwright:full`)

## 9) 로컬 실험 스크립트(주의)

- 루트에 `test-*.ts/js/sh` 파일들이 다수 있습니다. 이들은 CI에 연결된 “정규 테스트”라기보다, 로컬에서 기능/성능/로깅을 빠르게 확인하는 실험 도구 성격입니다.
- 에이전트가 변경할 때는 `npm` 스크립트로 연결되어 있는지(`package.json`)와 문서에서 언급되는지(`docs/`)를 먼저 확인하세요.

## 10) LSP/탐색 도구 메모

- 현재 환경에는 `typescript-language-server`가 설치되어 있지 않을 수 있어 LSP 심볼 탐색이 실패할 수 있습니다. 이 경우 `Grep`/`AST-grep` 기반으로 탐색하세요.
