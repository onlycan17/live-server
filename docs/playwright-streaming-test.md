# Playwright 스트리밍 테스트 설계서

## 목표

Playwright로 방송자와 시청자 화면을 동시에 열고, 실제 영상(가짜 영상 포함)이 넘어오는지 확인합니다. 이 테스트는 **“두 대의 TV와 송출기”**를 한 컴퓨터 안에서 흉내 내는 방식입니다.

## 전제

- 서버는 `npm run build` 후 `npm run start`로 실행합니다.
- 클라이언트는 서버가 제공하는 정적 파일(`public/`)을 사용합니다.
- 기본은 실제 카메라이며, 테스트는 `?camera=fake`로 가짜 영상을 사용합니다.
- 포트가 이미 사용 중이면 `PORT=3100`처럼 다른 값을 쓰고, Playwright는 `PLAYWRIGHT_BASE_URL`로 맞춥니다.
- Playwright가 브라우저를 못 찾으면 `PLAYWRIGHT_EXECUTABLE_PATH`로 경로를 직접 지정합니다.

## 테스트 시나리오

1. 방송자 페이지에서 방을 생성한다.
2. 시청자 페이지가 같은 방에 입장한다.
3. 방송자가 송출을 시작한다.
4. WebRTC로 영상 스트림이 연결되고, 시청자 화면에 영상이 표시된다.

## 구성 요소

- `public/broadcaster.html`: 방송자 화면(방 생성 + 송출 시작).
- `public/viewer.html`: 시청자 화면(방 입장 + 수신 확인).
- `public/streaming.js`: 공통 WebRTC/시그널링 로직.

## 실행 방법

1. 서버 실행: `npm run build` → `PORT=3100 npm run start`
2. Playwright로 두 탭 열기(방송자/시청자)
3. 방송자에서 생성된 `roomId`를 시청자에 전달

## 원클릭 실행

한 번에 “문 열고 조명 켜기”처럼 테스트를 돌리고 싶다면 아래를 사용합니다.

- `npm run test:playwright:full`: 서버 빌드/실행 후 테스트까지 자동.
- 기본 주소는 `http://127.0.0.1:3001`, 필요하면 `HOST`나 `PORT`를 바꿉니다.
- 예시: `HOST=127.0.0.1 PORT=3100 npm run test:playwright:full`
- 서버가 안 켜졌다면 `/tmp/playwright-server.log`를 확인합니다.

## MCP 수동 테스트 절차

Playwright MCP는 “리모컨”처럼 브라우저를 직접 눌러주는 방식입니다.

1. 방송자 페이지(`http://localhost:3001/broadcaster.html?camera=fake`)를 열고 `방 만들기`를 누릅니다.
2. 표시된 `방 ID`를 복사합니다.
3. 시청자 페이지(`http://localhost:3001/viewer.html`)에서 방 ID를 입력하고 `입장`을 누릅니다.
4. 방송자 페이지로 돌아와 `송출 시작`을 누릅니다.
5. 시청자 상태가 “수신 완료!”로 바뀌면 성공입니다.

## 성공 조건

- 시청자 페이지에 “수신됨” 상태가 표시된다.
- 시청자 영상 영역에서 실제 프레임이 갱신된다.

## 한계와 주의점

- 이 테스트는 **1:1 P2P** 연결이며, SFU 성능 테스트는 아닙니다.
- 네트워크가 다른 환경(모바일/외부망)에서는 STUN/TURN 설정이 필요합니다.
