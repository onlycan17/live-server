#!/usr/bin/env node

/**
 * Comprehensive Test Script for Multi-Broadcaster Live Streaming
 *
 * This script tests:
 * 1. Multiple simultaneous broadcasters
 * 2. Role switching functionality
 * 3. Stream selection for viewers
 * 4. WebSocket message handling
 * 5. Room state management
 */

const WebSocket = require("ws");
const http = require("http");

class LiveStreamTest {
  constructor() {
    this.serverUrl = "http://localhost:3001";
    this.wsUrl = "ws://localhost:3001";
    this.testResults = [];
    this.clients = new Map();
    this.rooms = new Map();
  }

  log(message, type = "info") {
    const timestamp = new Date().toISOString();
    const prefix = type === "error" ? "❌" : type === "success" ? "✅" : "📝";
    console.log(`[${timestamp}] ${prefix} ${message}`);
    this.testResults.push({ timestamp, type, message });
  }

  async createClient(userId, roomId) {
    const wsUrl = `${this.wsUrl}/ws?userId=${userId}&roomId=${roomId}`;
    this.log(`Attempting to connect to: ${wsUrl}`, "info");

    const ws = new WebSocket(wsUrl);
    const client = {
      userId,
      roomId,
      ws,
      messages: [],
      role: "viewer",
      connected: false,
    };

    return new Promise((resolve, reject) => {
      ws.on("open", () => {
        this.log(`Client ${userId} connected to room ${roomId}`);
        client.connected = true;
        resolve(client);
      });

      ws.on("message", (data) => {
        try {
          const message = JSON.parse(data);
          client.messages.push(message);
          this.log(`Client ${userId} received: ${JSON.stringify(message)}`, "info");
        } catch (error) {
          this.log(`Client ${userId} message parse error: ${error.message}`, "error");
        }
      });

      ws.on("error", (error) => {
        this.log(`Client ${userId} WebSocket error: ${error.message}`, "error");
        this.log(`Client ${userId} readyState: ${ws.readyState}`, "error");
        reject(error);
      });

      ws.on("close", (code, reason) => {
        this.log(`Client ${userId} disconnected, code: ${code}, reason: ${reason}`, "info");
        client.connected = false;
      });
    });
  }

  async sendAndWaitForResponse(client, message, expectedType, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`Timeout waiting for ${expectedType} response`));
      }, timeout);

      const messageHandler = (data) => {
        try {
          const response = JSON.parse(data);
          console.log(`🔍 Message handler looking for ${expectedType}, got: ${response.type}`);
          if (response.type === expectedType) {
            clearTimeout(timeoutId);
            client.ws.off("message", messageHandler);
            resolve(response);
          }
        } catch (error) {
          // Ignore parsing errors for now
        }
      };

      client.ws.on("message", messageHandler);

      this.log(`Client ${client.userId} sending: ${JSON.stringify(message)}`);
      client.ws.send(JSON.stringify(message));
    });
  }

  async testMultiBroadcasterScenario() {
    this.log("🚀 Testing Multi-Broadcaster Scenario", "info");

    const roomId = `test-room-${Date.now()}`;

    // Create broadcaster who creates the room
    const broadcaster1 = await this.createClient("broadcaster1", roomId);
    await this.sleep(1000);

    // Join second broadcaster to existing room
    const broadcaster2 = await this.createClient("broadcaster2", roomId);
    await this.sleep(1000);

    // Join viewer
    const viewer1 = await this.createClient("viewer1", roomId);
    await this.sleep(1000);

    try {
      // Check if room state messages were received
      const b1Messages = broadcaster1.messages.filter((m) => m.type === "room-state");
      const b2Messages = broadcaster2.messages.filter((m) => m.type === "room-state");
      const v1Messages = viewer1.messages.filter((m) => m.type === "room-state");

      if (b1Messages.length > 0 && b2Messages.length > 0 && v1Messages.length > 0) {
        this.log("✅ All clients received room state updates", "success");

        // Check latest room state
        const latestState1 = b1Messages[b1Messages.length - 1]?.payload;
        const latestState2 = b2Messages[b2Messages.length - 1]?.payload;
        const latestStateV1 = v1Messages[v1Messages.length - 1]?.payload;

        if (latestState1 && latestState2 && latestStateV1) {
          const broadcasterCount1 = latestState1.broadcasterCount;
          const broadcasterCount2 = latestState2.broadcasterCount;
          const broadcasterCountV1 = latestStateV1.broadcasterCount;

          if (broadcasterCount1 === 2 && broadcasterCount2 === 2 && broadcasterCountV1 === 2) {
            this.log("✅ All clients see 2 broadcasters", "success");
          } else {
            this.log(
              `❌ Broadcaster count mismatch: ${broadcasterCount1}, ${broadcasterCount2}, ${broadcasterCountV1}`,
              "error",
            );
          }
        }
      } else {
        this.log("❌ Missing room state updates", "error");
        this.log(
          `B1 messages: ${b1Messages.length}, B2 messages: ${b2Messages.length}, V1 messages: ${v1Messages.length}`,
          "error",
        );
      }
    } catch (error) {
      this.log(`❌ Multi-broadcaster test failed: ${error.message}`, "error");
    } finally {
      // Cleanup
      this.closeClient(broadcaster1);
      this.closeClient(broadcaster2);
      this.closeClient(viewer1);
    }
  }

  async testRoleSwitching() {
    this.log("🔄 Testing Role Switching", "info");

    const roomId = `role-switch-room-${Date.now()}`;
    const client1 = await this.createClient("role-switcher", roomId);

    try {
      await this.sleep(2000);

      // Request broadcaster role (switch from viewer to broadcaster)
      const response = await this.sendAndWaitForResponse(
        client1,
        {
          type: "request-broadcaster-role",
          userId: "role-switcher",
          payload: { requestedRole: "broadcaster" },
        },
        "broadcaster-role-approved",
      );

      if (response && response.payload && response.payload.role === "broadcaster") {
        this.log("✅ Role switch to broadcaster approved", "success");

        // Wait for room state update
        await this.sleep(500);

        // Switch back to viewer
        const response2 = await this.sendAndWaitForResponse(
          client1,
          {
            type: "request-broadcaster-role",
            userId: "role-switcher",
            payload: { requestedRole: "viewer" },
          },
          "broadcaster-role-approved",
        );

        if (response2 && response2.payload && response2.payload.role === "viewer") {
          this.log("✅ Role switch back to viewer successful", "success");
        } else {
          this.log("❌ Failed to switch back to viewer", "error");
        }
      } else {
        this.log("❌ Role switch to broadcaster denied", "error");
      }
    } catch (error) {
      this.log(`❌ Role switching test failed: ${error.message}`, "error");
    } finally {
      this.closeClient(client1);
    }
  }

  async testStreamSelection() {
    this.log("📺 Testing Stream Selection", "info");

    const roomId = `stream-select-room-${Date.now()}`;
    const broadcaster = await this.createClient("stream-broadcaster", roomId);
    const viewer = await this.createClient("stream-viewer", roomId);

    try {
      await this.sleep(2000);

      // First, switch viewer to broadcaster role to create a second broadcaster
      const broadcaster2 = await this.createClient("stream-broadcaster2", roomId);
      await this.sleep(1000);

      // Check if viewer sees multiple broadcasters in room state
      const viewerMessages = viewer.messages.filter((m) => m.type === "room-state");
      const latestRoomState = viewerMessages[viewerMessages.length - 1]?.payload;

      if (latestRoomState && latestRoomState.broadcasterCount >= 2) {
        this.log("✅ Viewer sees multiple broadcasters", "success");

        // Test stream selection from viewer side
        const response = await this.sendAndWaitForResponse(
          viewer,
          {
            type: "stream-selected",
            userId: "stream-viewer",
            payload: {
              selectedProducers: ["stream-broadcaster", "stream-broadcaster2"],
            },
          },
          "stream-selected",
        );

        if (response && response.type === "stream-selected") {
          this.log("✅ Stream selection working", "success");
        } else {
          this.log("❌ Stream selection failed", "error");
        }
      } else {
        this.log(
          `❌ Viewer doesn't see multiple broadcasters. Count: ${latestRoomState?.broadcasterCount || 0}`,
          "error",
        );
      }
    } catch (error) {
      this.log(`❌ Stream selection test failed: ${error.message}`, "error");
    } finally {
      this.closeClient(broadcaster);
      this.closeClient(viewer);
    }
  }

  async testWebSocketMessageHandling() {
    this.log("💬 Testing WebSocket Message Handling", "info");

    const roomId = `ws-test-room-${Date.now()}`;
    const client1 = await this.createClient("ws-tester", roomId);

    try {
      await this.sleep(2000);

      // Test various message types
      const messageTypes = [
        { type: "chat", data: { message: "Hello WebSocket!" } },
        { type: "room-state-request" },
        { type: "ping" },
      ];

      for (const message of messageTypes) {
        try {
          client1.ws.send(JSON.stringify(message));
          this.log(`✅ Sent message type: ${message.type}`, "success");
        } catch (error) {
          this.log(`❌ Failed to send ${message.type}: ${error.message}`, "error");
        }
      }
    } catch (error) {
      this.log(`❌ WebSocket message handling test failed: ${error.message}`, "error");
    } finally {
      this.closeClient(client1);
    }
  }

  async testRoomStateManagement() {
    this.log("🏠 Testing Room State Management", "info");

    const roomId = `room-state-${Date.now()}`;
    const client1 = await this.createClient("room-tester1", roomId);
    const client2 = await this.createClient("room-tester2", roomId);

    try {
      await this.sleep(2000);

      // Test room state synchronization
      const roomState1 = client1.messages.find((m) => m.type === "room-state");
      const roomState2 = client2.messages.find((m) => m.type === "room-state");

      if (roomState1 && roomState2) {
        const roomSize1 = roomState1.data?.viewers?.size || 0;
        const roomSize2 = roomState2.data?.viewers?.size || 0;

        if (roomSize1 === roomSize2 && roomSize1 === 1) {
          this.log("✅ Room state synchronized correctly", "success");
        } else {
          this.log(`❌ Room state mismatch: ${roomSize1} vs ${roomSize2}`, "error");
        }
      } else {
        this.log("❌ Missing room state messages", "error");
      }
    } catch (error) {
      this.log(`❌ Room state management test failed: ${error.message}`, "error");
    } finally {
      this.closeClient(client1);
      this.closeClient(client2);
    }
  }

  async runAllTests() {
    this.log("🧪 Starting Comprehensive Test Suite", "info");
    this.log(`Server URL: ${this.serverUrl}`, "info");
    this.log(`WebSocket URL: ${this.wsUrl}`, "info");

    try {
      await this.testMultiBroadcasterScenario();
      await this.sleep(1000);

      await this.testRoleSwitching();
      await this.sleep(1000);

      await this.testStreamSelection();
      await this.sleep(1000);

      await this.testWebSocketMessageHandling();
      await this.sleep(1000);

      await this.testRoomStateManagement();

      this.generateTestReport();
    } catch (error) {
      this.log(`❌ Test suite failed: ${error.message}`, "error");
    }
  }

  generateTestReport() {
    this.log("📊 TEST REPORT", "info");

    const successCount = this.testResults.filter((r) => r.type === "success").length;
    const errorCount = this.testResults.filter((r) => r.type === "error").length;
    const infoCount = this.testResults.filter((r) => r.type === "info").length;

    console.log("\n" + "=".repeat(50));
    console.log("📊 COMPREHENSIVE TEST RESULTS");
    console.log("=".repeat(50));
    console.log(`✅ Success: ${successCount}`);
    console.log(`❌ Errors: ${errorCount}`);
    console.log(`📝 Information: ${infoCount}`);
    console.log(`📈 Total: ${this.testResults.length}`);
    console.log("=".repeat(50));

    if (errorCount === 0) {
      this.log("🎉 ALL TESTS PASSED!", "success");
    } else {
      this.log(`⚠️  ${errorCount} test(s) failed`, "error");
    }

    // Log detailed results
    console.log("\n📋 Detailed Results:");
    this.testResults.forEach((result) => {
      const icon = result.type === "error" ? "❌" : result.type === "success" ? "✅" : "📝";
      console.log(`  ${icon} ${result.message}`);
    });
  }

  closeClient(client) {
    if (client && client.connected) {
      client.ws.close();
      this.log(`Client ${client.userId} closed`, "info");
    }
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Run the test suite
if (require.main === module) {
  const test = new LiveStreamTest();
  test.runAllTests().catch(console.error);
}

module.exports = LiveStreamTest;
