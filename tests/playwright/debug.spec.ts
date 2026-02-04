import { test, expect } from "@playwright/test";

test("debug module loading", async ({ browser }) => {
  const page = await browser.newPage();
  const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";

  await page.goto(`${baseUrl}/debug.html`);

  const pageTitle = await page.title();
  console.log("Page title:", pageTitle);

  page.on("console", (msg) => {
    console.log("Browser console:", msg.type(), msg.text());
  });

  await page.waitForTimeout(3000);

  const status = await page.locator("#status").textContent();
  console.log("Status:", status);

  const functionsText = await page.locator("#functions").textContent();
  console.log("Functions:", functionsText);

  const hasCreateBroadcaster = await page.evaluate(() => {
    return typeof (window as any).createBroadcaster === "function";
  });

  const hasConnectWebSocket = await page.evaluate(() => {
    return typeof (window as any).connectWebSocket === "function";
  });

  console.log("Has createBroadcaster:", hasCreateBroadcaster);
  console.log("Has connectWebSocket:", hasConnectWebSocket);

  expect(status).toContain("successfully");
  expect(hasCreateBroadcaster).toBe(true);
  expect(hasConnectWebSocket).toBe(true);
});
