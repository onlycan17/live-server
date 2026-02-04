const WebSocket = require("ws");

console.log("🧪 Testing WebSocket connection to server...");

const ws = new WebSocket("ws://localhost:3001/ws");

ws.on("open", () => {
  console.log("✅ WebSocket connection established!");

  // Test basic communication
  ws.send(
    JSON.stringify({
      type: "test",
      userId: "test_user",
      message: "Hello from test client",
    }),
  );
});

ws.on("message", (data) => {
  const message = JSON.parse(data.toString());
  console.log("📨 Received message:", message);

  if (message.type === "room-closed") {
    console.log("✅ Server responded correctly - WebSocket is working!");
    ws.close();
  }
});

ws.on("error", (error) => {
  console.error("❌ WebSocket error:", error.message);
});

ws.on("close", () => {
  console.log("🔌 WebSocket connection closed");
});
