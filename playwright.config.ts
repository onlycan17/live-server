import { defineConfig } from "@playwright/test";
import fs from "fs";
import os from "os";
import path from "path";

const fallbackExecutablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const armChromiumPath = path.join(
  os.homedir(),
  "Library",
  "Caches",
  "ms-playwright",
  "chromium-1208",
  "chrome-mac-arm64",
  "Google Chrome for Testing.app",
  "Contents",
  "MacOS",
  "Google Chrome for Testing",
);
const executablePath =
  fallbackExecutablePath ?? (fs.existsSync(armChromiumPath) ? armChromiumPath : undefined);

export default defineConfig({
  testDir: "tests/playwright",
  timeout: 60000,
  use: {
    headless: true,
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      // Headless WebRTC(E2E) 안정화를 위한 플래그 세트
      // - mDNS(.local) 호스트 후보를 끄고, 자동재생/권한/가짜 디바이스로 테스트 변수를 줄입니다.
      args: [
        "--disable-features=WebRtcHideLocalIpsWithMdns",
        "--autoplay-policy=no-user-gesture-required",
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "--disable-ipv6",
      ],
    },
  },
});
