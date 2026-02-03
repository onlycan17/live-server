const { RecoverableWebSocket } = require("./dist/utils/ConnectionManager");

async function testConnectionRecovery() {
  console.log("🔄 Testing Connection Recovery");

  const userId = `recovery-test-${Date.now()}`;
  const roomId = `recovery-room-${Date.now()}`;

  // Create a recoverable WebSocket connection
  const ws = new RecoverableWebSocket(userId, roomId);

  let connectionCount = 0;
  let messageCount = 0;

  // Track connection events
  ws.connectionManager.onConnected(() => {
    connectionCount++;
    console.log(`✅ Connection established (attempt ${connectionCount})`);
  });

  ws.connectionManager.onError((error) => {
    console.error(`❌ Connection error: ${error.message}`);
  });

  // Track received messages
  ws.connectionManager.onMessage = (data) => {
    messageCount++;
    console.log(`📨 Received message ${messageCount}:`, JSON.parse(data.toString()).type);
  };

  try {
    // Connect to server
    console.log("🔗 Connecting to server...");
    await ws.connect();

    // Wait for connection to establish
    await new Promise((resolve) => setTimeout(resolve, 2000));

    if (ws.isConnected()) {
      console.log("✅ Initial connection successful");

      // Send test messages
      console.log("📤 Sending test messages...");
      ws.send({
        type: "test-message",
        userId,
        roomId,
        payload: { message: "Connection recovery test" },
      });

      // Wait for messages to be sent
      await new Promise((resolve) => setTimeout(resolve, 1000));

      console.log("🔌 Simulating network disconnection...");
      ws.connectionManager.disconnect();

      // Wait for reconnection attempts
      console.log("⏳ Waiting for reconnection...");
      await new Promise((resolve) => setTimeout(resolve, 8000));

      // Check reconnection status
      const state = ws.getState();
      console.log(`📊 Connection state:`, {
        connected: state.isConnected,
        reconnectAttempts: state.reconnectAttempts,
        queueSize: ws.connectionManager.getQueueSize(),
      });

      // Try to send another message after reconnection
      if (ws.isConnected()) {
        console.log("📤 Sending message after reconnection...");
        ws.send({
          type: "post-recovery-message",
          userId,
          roomId,
          payload: { message: "Message sent after reconnection" },
        });

        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      console.log(`🎯 Test Results:`);
      console.log(`   - Connection attempts: ${connectionCount}`);
      console.log(`   - Messages received: ${messageCount}`);
      console.log(
        `   - Final connection status: ${ws.isConnected() ? "Connected" : "Disconnected"}`,
      );

      if (connectionCount > 1) {
        console.log("✅ Connection recovery working!");
      } else {
        console.log("⚠️  No reconnection occurred - might need manual disconnection test");
      }
    } else {
      console.log("❌ Initial connection failed");
    }
  } catch (error) {
    console.error("🚨 Test failed:", error);
  } finally {
    // Clean up
    ws.disconnect();
    console.log("🧹 Test completed, connection closed");
  }
}

// Run the test
testConnectionRecovery().catch(console.error);
