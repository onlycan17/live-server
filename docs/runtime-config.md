# Runtime configuration

## Environment variables

- PORT: numeric port; defaults to 3001. If set to a non-number, the server stops with a clear error.
- HOST: bind address; defaults to 0.0.0.0 (so other devices on the network can connect).

## LAN(외부 아이피) 접속

같은 와이파이/같은 네트워크의 다른 기기에서 접속하려면, 서버가 `0.0.0.0`으로 바인딩되어 있어야 합니다.

- 예: `http://<내 PC의 LAN IP>:3001/broadcaster.html`

WebRTC가 NAT(공유기 뒤) 환경에서 외부로 나가야 한다면 `ANNOUNCED_IP`를 공인 IP로 설정해야 합니다.

## Rationale

We validate PORT early so the server fails fast instead of crashing later.
