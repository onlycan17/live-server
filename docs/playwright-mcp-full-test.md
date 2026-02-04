# Playwright MCP 전체 기능 테스트 기록

## 목표

Playwright MCP를 리모컨처럼 써서 방송자/시청자 흐름이 **끝까지 연결되는지** 확인합니다.

## 범위

- 방송자 화면: `public/broadcaster.html`
- 시청자 화면: `public/viewer.html`
- 공통 WebRTC/시그널링: `public/streaming.js`
- 서버: `src/` 전체

## 환경

- 기본 주소: `http://localhost:3001`
- 카메라: `?camera=fake`로 가짜 영상 사용

## 계획

1. 자동 검사: `npm run format` → `npm run lint` → `npm test`
2. E2E 자동 테스트: `npm run test:playwright:full`
3. MCP 수동 테스트:
   - 방송자 페이지 열기 → 방 만들기
   - 시청자 페이지 열기 → 방 ID 입력 → 입장
   - 방송자에서 송출 시작
   - 시청자 상태가 “수신 완료!”로 바뀌는지 확인

## 실행 결과

- 상태: 완료
- 자동 검사 결과: `npm run format` / `npm run lint` / `npm test` 모두 통과
- E2E 자동 테스트 결과: `npm run test:playwright:full` 통과 (1/1)
  - 참고: 기존에 서버가 켜져 있어 그 서버를 사용했습니다.
- MCP 수동 테스트 결과: 통과
  - 방 ID 생성 → 시청자 입장 → 송출 시작 → 시청자 상태 “수신 완료!” 확인
