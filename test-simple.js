const WebSocket = require("ws");

const ws = new WebSocket("ws://localhost:3001/ws?userId=test&roomId=test-room");

ws.on("open", () => {
  console.log("✅ Connected to WebSocket server");

  // Send a test message
  ws.send(
    JSON.stringify({
      type: "create-room",
      userId: "test",
      payload: {
        name: "Test Room",
      },
    }),
  );
});

ws.on("message", (data) => {
  console.log("📨 Received:", data.toString());
});

ws.on("error", (error) => {
  console.log("❌ WebSocket error:", error.message);
});

ws.on("close", (code, reason) => {
  console.log("🔌 Connection closed:", code, reason.toString());
});
