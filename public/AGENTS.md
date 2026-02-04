# public (Agent Notes)

이 디렉터리는 “실험용 조종석”입니다. 서버가 제공하는 정적 페이지/스크립트로 방송자/시청자 흐름을 직접 테스트합니다.

## 어디를 보면 되나(작업별 지도)

- 방송자 UI(버튼/DOM id가 테스트 기준): `public/broadcaster.html`
- 시청자 UI: `public/viewer.html`
- 공통 WebSocket/WebRTC 모듈(브라우저 ESM): `public/streaming.js`
- 디버그 페이지(모듈 로딩 확인): `public/debug.html`, `public/debug-test.html`
- 실제 카메라 테스트 페이지: `public/real-camera-test.html`

## 이 디렉터리의 규칙(프로젝트 특화)

- **모듈 로딩 방식**: HTML에서 `import("/streaming.js")`로 ESM 모듈을 불러오고, 필요한 함수를 `window.*`에 붙여 씁니다.
- **DOM id는 계약**: Playwright 테스트가 `#create-room`, `#room-id`, `#status` 같은 id를 직접 조회합니다. id 변경은 테스트/문서까지 같이 업데이트해야 합니다.
- **가짜 카메라**: 방송자 페이지에 `?camera=fake`를 붙이면 캔버스 기반 가짜 스트림을 씁니다.

## 변경 시 주의점

- `public/streaming.js`는 브라우저 런타임 코드입니다(ESM). Node 전용 API를 쓰면 바로 깨집니다.
- WebSocket 경로는 `WS_PATH=/ws`(서버 설정)와 맞춰야 하며, 기본 클라 경로는 `"/ws"`입니다.

## 빠른 검증(수동)

- 방송자: `http://localhost:3001/broadcaster.html?camera=fake`
- 시청자: `http://localhost:3001/viewer.html`
- 서버 준비 확인: `http://localhost:3001/health`
