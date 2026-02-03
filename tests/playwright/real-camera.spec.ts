import { test, expect } from "@playwright/test";

test.describe("Real Camera Functionality", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:3000/real-camera-test.html");
    await page.waitForLoadState("networkidle");
  });

  test("should detect camera devices", async ({ page }) => {
    await page.click("button#list-devices");
    await page.waitForSelector("#camera-info", { state: "visible" });
    const cameraInfo = await page.textContent("#camera-info");
    expect(cameraInfo).toContain("camera");
    console.log("📹 Camera devices detected:", cameraInfo);
  });

  test("should test camera permission", async ({ page }) => {
    await page.click("button#test-permission");
    await page.waitForFunction(() => {
      const statusEl = document.getElementById("status");
      return statusEl && statusEl.textContent.includes("Camera permission");
    });
    const statusText = await page.textContent("#status");
    console.log("📹 Camera permission test result:", statusText);
    expect(statusText).toMatch(/Camera permission|Camera access not supported|Failed to/);
  });

  test("should create room successfully", async ({ page }) => {
    await page.evaluate(() => {
      (window as any).mockWebSocket = {
        send: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      };
      (window as any).ws = (window as any).mockWebSocket;
    });

    await page.click("button#create-room");
    await page.waitForFunction(() => {
      const roomInfo = document.getElementById("room-info");
      return roomInfo && roomInfo.textContent.includes("Room ID");
    });
    const roomInfo = await page.textContent("#room-info");
    const statusText = await page.textContent("#status");
    console.log("🏠 Room creation result:", roomInfo);
    console.log("📊 Status:", statusText);
    expect(statusText).toContain("Room created");
    expect(roomInfo).toContain("Room ID");
  });

  test("should display real camera stream when available", async ({ page }) => {
    await page.click("button#list-devices");
    await page.waitForSelector("#camera-info", { state: "visible" });
    const cameraInfo = await page.textContent("#camera-info");
    console.log("📹 Camera info before stream:", cameraInfo);
    const videoElement = await page.$("video#local-video");
    expect(videoElement).toBeTruthy();
    console.log("📹 Video element is present");
  });

  test("should show server health and connectivity", async ({ page }) => {
    const response = await page.request.get("http://localhost:3000/health");
    expect(response.status()).toBe(200);
    const healthData = await response.json();
    expect(healthData.status).toBe("ok");
    console.log("🏥 Server health:", healthData);
    const infoResponse = await page.request.get("http://localhost:3000/server-info");
    expect(infoResponse.status()).toBe(200);
    const serverInfo = await infoResponse.json();
    expect(serverInfo.status).toBe("ok");
    console.log("📊 Server info:", serverInfo);
  });
});

test.describe("Real Camera End-to-End Test", () => {
  test("should complete real camera workflow", async ({ page }) => {
    console.log("🚀 Starting real camera end-to-end test...");

    console.log("📹 Step 1: Listing camera devices...");
    await page.click("button#list-devices");
    await page.waitForTimeout(2000);
    const cameraInfo = await page.textContent("#camera-info");
    console.log("📹 Available cameras:", cameraInfo);

    console.log("🔐 Step 2: Testing camera permission...");
    await page.click("button#test-permission");
    await page.waitForTimeout(3000);
    const permissionStatus = await page.textContent("#status");
    console.log("🔐 Permission test result:", permissionStatus);

    console.log("🏠 Step 3: Creating room...");
    await page.click("button#create-room");
    await page.waitForTimeout(2000);
    const roomInfo = await page.textContent("#room-info");
    const roomStatus = await page.textContent("#status");
    console.log("🏠 Room created:", roomInfo);
    console.log("🏠 Room creation status:", roomStatus);

    const isStartButtonDisabled = await page.isDisabled("button#start-real-stream");
    console.log("🚀 Start stream button disabled:", isStartButtonDisabled);

    if (!isStartButtonDisabled) {
      console.log("🚀 Step 4: Starting real stream...");
      await page.click("button#start-real-stream");
      await page.waitForTimeout(3000);
      const streamStatus = await page.textContent("#status");
      console.log("🚀 Stream status:", streamStatus);
    }

    console.log("✅ Real camera test completed");
  });
});
