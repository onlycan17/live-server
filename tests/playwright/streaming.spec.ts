import { test, expect } from "@playwright/test";

test("방송자 -> 시청자 스트리밍 연결", async ({ browser }) => {
  const broadcaster = await browser.newPage();
  const viewer = await browser.newPage();
  const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

  await broadcaster.goto(`${baseUrl}/broadcaster.html?camera=fake`);

  const pageTitle = await broadcaster.title();
  console.log("Page title:", pageTitle);

  const createRoomButton = await broadcaster.locator("#create-room").count();
  console.log("Create room button count:", createRoomButton);

  broadcaster.on("console", (msg) => {
    console.log("Browser console:", msg.type(), msg.text());
    if (msg.type() === "error") {
      console.log("Browser error:", msg.text());
    }
  });

  // Listen for page errors
  broadcaster.on("pageerror", (error) => {
    console.log("Page error:", error.message);
    console.log("Stack:", error.stack);
  });

  await broadcaster.locator("#create-room").click();
  console.log("Clicked create room button");
  await broadcaster.waitForTimeout(5000);

  console.log("Waiting for room ID to be populated...");
  const roomTextBefore = await broadcaster.locator("#room-id").textContent();
  console.log("Room text before wait:", roomTextBefore);

  await broadcaster.waitForFunction(
    () => {
      const roomText = document.querySelector("#room-id")?.textContent?.trim();
      console.log("Checking room text:", roomText);
      return roomText !== "방 ID: -";
    },
    null,
    { timeout: 30000 },
  );
  console.log("Room ID populated");

  const roomText = await broadcaster.locator("#room-id").textContent();
  console.log("Room text content:", roomText);
  expect(roomText).toBeTruthy();
  const roomId = roomText?.replace("방 ID:", "").trim();
  console.log("Extracted room ID:", roomId);
  expect(roomId).toBeTruthy();
  console.log("Room created with ID:", roomId);

  await viewer.goto(`${baseUrl}/viewer.html`);
  await viewer.locator("#room-id").fill(roomId ?? "");
  await viewer.locator("#join-room").click();
  await viewer.waitForTimeout(2000);

  broadcaster.locator("#start-stream").click();
  console.log("Broadcast started");

  await expect(viewer.locator("#status")).toHaveText(/영상 수신 대기 중/);
  console.log("Viewer received stream");

  console.log("Waiting for viewer to receive stream...");
  await viewer.waitForFunction(
    () => {
      const video = document.querySelector("video");
      console.log("Video element found:", !!video);
      if (!video || !video.srcObject) {
        return false;
      }
      // @ts-expect-error - getTracks is available in actual browser context
      const tracks = video.srcObject.getTracks();
      console.log("Stream tracks found:", tracks.length);
      return tracks.length > 0;
    },
    null,
    { timeout: 30000 },
  );

  const hasStreamTracks = await viewer.evaluate(() => {
    const video = document.querySelector("video");
    if (!video || !video.srcObject) {
      return false;
    }
    // @ts-expect-error - getTracks is available in actual browser context
    return video.srcObject.getTracks().length > 0;
  });

  console.log("Stream tracks found:", hasStreamTracks);
  expect(hasStreamTracks).toBe(true);

  // WebRTC는 트랙이 붙은 직후에도 실제 프레임이 도착하기까지 약간 시간이 걸릴 수 있어,
  // readyState가 충분히 올라올 때까지 기다립니다.
  await viewer.waitForFunction(
    () => {
      const video = document.querySelector("video");
      return !!video && video.readyState >= 2;
    },
    null,
    { timeout: 30000 },
  );

  const isVideoPlaying = await viewer.evaluate(() => {
    const video = document.querySelector("video");
    return video && video.readyState >= 2;
  });

  console.log("Video playing:", isVideoPlaying);
  expect(isVideoPlaying).toBe(true);
});
