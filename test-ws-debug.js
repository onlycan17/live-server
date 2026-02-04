const WebSocket = require("ws");

const ws = new WebSocket("ws://localhost:3001/ws?userId=testuser&roomId=testroom");

ws.on("open", function open() {
  console.log("✅ Connected!");

  // Send a test message
  ws.send(
    JSON.stringify({
      type: "create-room",
      userId: "testuser",
      payload: {
        name: "Test Room",
      },
    }),
  );
});

ws.on("message", function incoming(data) {
  console.log("📨 Received:", data.toString());
});

ws.on("error", function error(err) {
  console.log("❌ Error:", err.message);
});

ws.on("close", function close() {
  console.log("🔌 Closed");
});
