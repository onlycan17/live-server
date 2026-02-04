# tests/playwright (Agent Notes)

이 디렉터리는 “리허설 무대(E2E)”입니다. 브라우저 2개(방송자/시청자)를 띄워 실제 송출 흐름을 검증합니다.

## 실행 명령

- 전체: `npm run test:playwright`
- 서버까지 자동: `npm run test:playwright:full`
- 단일 spec: `npm run test:playwright -- tests/playwright/streaming.spec.ts`
- 이름 필터: `npm run test:playwright -- -g "방송자"`

## 환경 변수

- `PLAYWRIGHT_BASE_URL` (기본 `http://localhost:3001`)
- 브라우저 실행 경로가 필요하면 `PLAYWRIGHT_EXECUTABLE_PATH` 사용(`playwright.config.ts`)

## 이 디렉터리의 규칙(프로젝트 특화)

- UI 셀렉터는 `public/*.html`의 id를 기준으로 합니다(깨지기 쉬운 계약).
- `page.evaluate`/`waitForFunction` 안 says 타입은 브라우저 컨텍스트라 TS가 완벽히 알기 어렵습니다.
  - 이 repo는 `@ts-expect-error`를 “브라우저에선 존재하지만 TS에선 모르는 API”에만 좁게 쓰는 패턴이 있습니다.

## 실패 시 디버그 팁

- 서버 로그: `/tmp/playwright-server.log` (`scripts/run-playwright.sh`)
- 인터랙티브 디버그: `PWDEBUG=1 npm run test:playwright -- tests/playwright/streaming.spec.ts`
- 브라우저 로그: `DEBUG=pw:browser* npm run test:playwright -- tests/playwright/streaming.spec.ts`
