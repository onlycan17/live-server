## 외부(공인 IP)에서 라이브가 안 붙는 이유

페이지(`/health`, `broadcaster.html`)는 열리는데 라이브(WebRTC)가 안 붙는 경우는 보통 두 가지가 겹칩니다.

1. HTTPS(보안 접속)가 아니라서 카메라 권한이 막힘

- 브라우저는 카메라/마이크(getUserMedia)를 대부분 **HTTPS**에서만 허용합니다.
- 예외로 `localhost`는 개발 편의상 허용되는 경우가 많습니다.

2. mediasoup(WebRTC 미디어)가 쓰는 UDP 포트가 외부에서 막힘

- HTTP 서버 포트(예: 3001)만 열어서는 부족합니다.
- mediasoup는 미디어 전송용으로 별도의 UDP 포트 범위를 사용합니다.

## 최소 체크리스트

### A. 페이지 접속(HTTP)

- `http://<공인IP>:3001/health` 가 열리면 포트포워딩(3001/TCP)은 된 상태입니다.

### B. 방송(카메라) 송출

- 외부 도메인/공인 IP에서 방송자까지 하려면 HTTPS가 필요합니다.
- 실무적으로는 Caddy/Nginx 같은 리버스 프록시(앞단 서버)를 두고 Let's Encrypt로 TLS 인증서를 붙입니다.

### C. 시청/미디어(WebRTC)

1. `.env`에 공인 IP를 설정
   - `ANNOUNCED_IP=<공인IP>`
2. 방화벽/공유기에서 UDP 포트 범위를 열기/포워딩
   - 기본 범위: `MEDIASOUP_RTC_MIN_PORT=10000`, `MEDIASOUP_RTC_MAX_PORT=20000`
   - 이 범위를 서버 머신으로 UDP 포워딩하세요.

## 참고

- 같은 Wi-Fi에서 공인 IP로 접속이 안 되는 경우가 있는데(헤어핀 NAT), 휴대폰 LTE/5G에서 테스트하는 게 가장 확실합니다.
