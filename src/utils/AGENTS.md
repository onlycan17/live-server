# src/utils (Agent Notes)

이 디렉터리는 “계기판/안전장치”입니다. 로깅/에러 처리/재시도/연결 복구 같은 공통 기능이 모여 있습니다.

## 어디를 보면 되나(작업별 지도)

- 커스텀 로거 구현(레벨/파일로테이션/메타데이터): `src/utils/Logger.ts`
- 로깅 환경변수 파싱/검증 + 로거 생성: `src/utils/LoggingConfig.ts`
- 구조화 에러 + 재시도(withRetry): `src/utils/ErrorHandler.ts`
- WS 재연결/상태 보존(클라이언트 성격): `src/utils/ConnectionManager.ts`
- 프로덕션 로깅 프리셋: `src/utils/ProductionLoggingConfig.ts`

## 이 디렉터리의 규칙(프로젝트 특화)

- **로거 사용 우선순위**: 서비스 로직은 `Logger` 기반 로깅을 우선하고, 디버그용 `console.*`는 최소화합니다.
- **메타데이터**: 로그에 `userId`, `roomId`, `operation`, `attempt` 같은 컨텍스트를 함께 넣는 패턴이 있습니다.
- **재시도 규칙**: 재시도 가능한 흐름은 `ErrorHandler` + `withRetry`로 감싸고, 에러 코드는 `ERROR_CODES`를 씁니다.

## 환경 변수(로깅)

- `NODE_ENV` / `LOG_LEVEL`
- `LOG_ENABLE_CONSOLE`, `LOG_ENABLE_FILE`, `LOG_FILE_PATH`
- `LOG_MAX_FILE_SIZE`, `LOG_MAX_FILES`
- `LOG_ENABLE_CORRELATION`, `LOG_WEBSOCKET_EVENTS`, `LOG_PERFORMANCE_METRICS`, `LOG_ERROR_STACK_TRACES`

## 변경 시 주의점

- `Logger`는 싱글톤 패턴(`Logger.getInstance`)입니다. 테스트/실행 간 설정이 공유될 수 있으니 초기화 순서에 주의하세요.
- `ConnectionManager`는 브라우저/WS 환경(글로벌 WebSocket)을 전제합니다. Node 전용 코드로 착각해서 변경하지 마세요.

## 금지/회피(이 디렉터리 한정)

- 조용한 실패(빈 catch) 금지: 에러는 최소한 로그/구조화된 반환으로 드러나야 합니다.
- 타입 오류 숨기기(`as any`, `@ts-ignore`)는 가급적 피하고, 불가피하면 범위를 최소화합니다.
