#!/usr/bin/env bash
set -euo pipefail

if [ -n "${PLAYWRIGHT_BASE_URL:-}" ]; then
  echo "PLAYWRIGHT_BASE_URL이 설정되어 있어 외부 서버를 사용합니다: ${PLAYWRIGHT_BASE_URL}"
  npm run test:playwright
  exit 0
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "curl이 필요합니다. curl을 설치한 뒤 다시 실행해주세요." >&2
  exit 1
fi

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-3000}"
export HOST PORT
BASE_URL="http://${HOST}:${PORT}"
export PLAYWRIGHT_BASE_URL="${BASE_URL}"

SERVER_STARTED=false
SERVER_PID=""

server_ready() {
  curl -fsS "${BASE_URL}/broadcaster.html" >/dev/null 2>&1
}

cleanup() {
  if [ "${SERVER_STARTED}" = true ]; then
    echo "서버를 종료합니다..."
    kill "${SERVER_PID}" 2>/dev/null || true
  fi
}

trap cleanup EXIT

if server_ready; then
  echo "이미 서버가 실행 중입니다: ${BASE_URL}"
  npm run test:playwright
  exit 0
fi

echo "서버 빌드를 시작합니다..."
npm run build

echo "서버를 실행합니다: ${BASE_URL}"
HOST="${HOST}" PORT="${PORT}" npm start > /tmp/playwright-server.log 2>&1 &
SERVER_PID=$!
SERVER_STARTED=true

echo "서버 준비를 기다리는 중..."
for _ in {1..40}; do
  if server_ready; then
    echo "서버가 준비되었습니다."
    break
  fi
  sleep 0.5
done

if ! server_ready; then
  echo "서버가 준비되지 않았습니다: ${BASE_URL}" >&2
  echo "로그 확인: /tmp/playwright-server.log" >&2
  exit 1
fi

npm run test:playwright
