# src/services (Agent Notes)

이 디렉터리는 “서버의 엔진룸”입니다. 방/권한/WS/mediasoup/WebRTC 같은 핵심 흐름이 여기서 돌아갑니다.

## 어디를 보면 되나(작업별 지도)

- 방 생성/입장/퇴장: `src/services/Room.ts`
- JWT 인증/토큰: `src/services/Auth.ts`
- WebSocket 메시지 라우팅(대부분의 기능): `src/services/WebSocketHandler.ts`
- mediasoup 리소스(Worker/Router/Room): `src/services/MediasoupService.ts`
- WebRTC peer/producer/consumer: `src/services/WebRtcHandler.ts`
- 채팅 저장/타이핑 상태: `src/services/ChatService.ts`
- 녹화 세션/파일 목록: `src/services/RecordingService.ts`

## 이 디렉터리의 규칙(프로젝트 특화)

- **상태 저장소**: Room/clients/offerCache 등은 메모리(Map) 기반입니다. 프로세스 재시작 시 초기화됩니다.
- **실패 표현 패턴**: 단순 실패는 `false`/`null`로 반환하는 케이스가 많습니다(호출부에서 분기).
- **메시지 스키마**: WS payload 타입은 `src/types/index.ts`의 `SignalingMessage`/관련 타입을 기준으로 합니다.

## 변경 시 주의점(실수 방지)

- `src/services/WebSocketHandler.ts`는 파일이 크고(핫스팟) 메시지 타입 스위치가 많습니다. 버그 수정은 “한 메시지 타입씩” 최소 변경으로.
- 브라우저 테스트 UI(`public/*.html`)는 고정된 DOM id를 사용합니다(예: `#create-room`, `#room-id`). 서버 메시지/상태 변경 시 E2E가 같이 깨질 수 있습니다.
- `ANNOUNCED_IP`는 NAT 환경에서 mediasoup가 외부로 광고하는 IP입니다(로컬 테스트는 보통 비워도 됩니다).

## 금지/회피(이 디렉터리 한정)

- 메시지 타입 문자열을 여기저기 새로 만들지 말고, `src/types/index.ts`에 먼저 반영 후 사용하세요.
- “로그만 추가” 목적의 대규모 `console.log` 확산은 피하세요(가능하면 커스텀 `Logger` 사용).
