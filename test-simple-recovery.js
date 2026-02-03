const { RecoverableWebSocket } = require("./dist/utils/ConnectionManager");

async function testConnectionRecovery() {
  console.log("🔄 Testing Connection Recovery");

  const userId = `recovery-test-${Date.now()}`;
  const roomId = `recovery-room-${Date.now()}`;

  // Create a recoverable WebSocket connection
  const ws = new RecoverableWebSocket(userId, roomId);

  let connectionCount = 0;
  let disconnectionCount = 0;

  // Track connection events
  ws.connectionManager.onConnected(() => {
    connectionCount++;
    console.log(`✅ Connection established (attempt ${connectionCount})`);
  });

  ws.connectionManager.onError((error) => {
    console.error(`❌ Connection error: ${error.message}`);
  });

  try {
    // Connect to server
    console.log("🔗 Connecting to server...");
    await ws.connect();

    // Wait for connection to establish
    await new Promise((resolve) => setTimeout(resolve, 2000));

    console.log("✅ Initial connection successful");

    // Disconnect and simulate reconnection
    console.log("🔌 Disconnecting gracefully...");
    ws.disconnect();

    // Wait a moment
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Reconnect manually
    console.log("🔄 Attempting manual reconnection...");
    await ws.connect();

    // Wait for connection
    await new Promise((resolve) => setTimeout(resolve, 2000));

    console.log(`🎯 Test Results:`);
    console.log(`   - Connection attempts: ${connectionCount}`);
    console.log(`   - Final connection status: ${ws.isConnected() ? "Connected" : "Disconnected"}`);

    if (connectionCount > 1) {
      console.log("✅ Connection recovery working!");
    } else {
      console.log("⚠️  Only one connection established");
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
