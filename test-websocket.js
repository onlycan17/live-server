const WebSocket = require("ws");

// Test script to simulate broadcaster and viewer connections
console.log("🧪 Starting WebSocket test...");

// Test broadcaster
const broadcasterWs = new WebSocket("ws://localhost:3000/ws");

broadcasterWs.on("open", () => {
  console.log("🎬 Broadcaster connected");

  // Create room
  broadcasterWs.send(
    JSON.stringify({
      type: "create-room",
      userId: "broadcaster_test_123",
      payload: {
        name: "Test Room",
      },
    }),
  );
});

broadcasterWs.on("message", (data) => {
  const message = JSON.parse(data.toString());
  console.log("📨 Broadcaster received:", message);

  if (message.type === "room-created") {
    console.log("✅ Room created, sending offer...");

    // Simulate WebRTC offer
    setTimeout(() => {
      broadcasterWs.send(
        JSON.stringify({
          type: "offer",
          userId: "broadcaster_test_123",
          roomId: message.roomId,
          payload: {
            sdp: "v=0\r\no=- 123456 2 IN IP4 127.0.0.1\r\ns=-\r\nc=IN IP4 127.0.0.1\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96 97\r\na=rtcp:9 IN IP4 0.0.0.0\r\na=ice-options:trickle\r\na=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33\r\na=setup:actpass\r\na=mid:video0\r\na=sendonly\r\na=rtpmap:96 H264/90000\r\na=rtcp-fb:96 ccm fir\r\na=rtcp-fb:96 nack\r\na=rtcp-fb:96 nack pli\r\na=rtcp-fb:96 ccm fir\r\na=rtcp-fb:96 nack\r\na=rtcp-fb:96 nack pli\r\na=rtpmap:97 rtx/90000\r\na=fmtp:97 apt=96\r\n",
          },
        }),
      );
    }, 1000);
  }
});

// Test viewer
const viewerWs = new WebSocket("ws://localhost:3000/ws");
let roomIdFromBroadcaster = null;

viewerWs.on("open", () => {
  console.log("👁️ Viewer connected");

  // Will join room after broadcaster creates it
});

// Handle broadcaster's room creation message to get the room ID
broadcasterWs.on("message", (data) => {
  const message = JSON.parse(data.toString());
  console.log("📨 Broadcaster received:", message);

  if (message.type === "room-created") {
    roomIdFromBroadcaster = message.roomId;
    console.log("✅ Room created, sending offer...");

    // Simulate WebRTC offer
    setTimeout(() => {
      broadcasterWs.send(
        JSON.stringify({
          type: "offer",
          userId: "broadcaster_test_123",
          roomId: message.roomId,
          payload: {
            sdp: "v=0\r\no=- 123456 2 IN IP4 127.0.0.1\r\ns=-\r\nc=IN IP4 127.0.0.1\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96 97\r\na=rtcp:9 IN IP4 0.0.0.0\r\na=ice-options:trickle\r\na=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33\r\na=setup:actpass\r\na=mid:video0\r\na=sendonly\r\na=rtpmap:96 H264/90000\r\na=rtcp-fb:96 ccm fir\r\na=rtcp-fb:96 nack\r\na=rtcp-fb:96 nack pli\r\na=rtcp-fb:96 ccm fir\r\na=rtcp-fb:96 nack\r\na=rtcp-fb:96 nack pli\r\na=rtpmap:97 rtx/90000\r\na=fmtp:97 apt=96\r\n",
          },
        }),
      );
    }, 1000);

    // Now join viewer to the same room
    setTimeout(() => {
      viewerWs.send(
        JSON.stringify({
          type: "join-room",
          userId: "viewer_test_456",
          roomId: roomIdFromBroadcaster,
        }),
      );
    }, 2000);
  }
});

viewerWs.on("message", (data) => {
  const message = JSON.parse(data.toString());
  console.log("📨 Viewer received:", message);

  if (message.type === "user-joined") {
    console.log("✅ Viewer joined room, should receive offers now");
  }
});

// Handle errors
[broadcasterWs, viewerWs].forEach((ws) => {
  ws.on("error", (error) => {
    console.error("❌ WebSocket error:", error);
  });

  ws.on("close", () => {
    console.log("🔌 WebSocket closed");
  });
});
