const WebSocket = require("ws");

async function testRoomCreation() {
  console.log("🧪 Testing Room Creation and Multi-Broadcaster");

  const roomId = `test-room-${Date.now()}`;
  console.log(`🏠 Using room ID: ${roomId}`);

  // Create first broadcaster (who creates the room)
  const broadcaster1 = new WebSocket(`ws://localhost:3000/ws?userId=broadcaster1&roomId=${roomId}`);

  return new Promise((resolve, reject) => {
    let messages1 = [];

    broadcaster1.on("open", () => {
      console.log("✅ Broadcaster 1 connected");

      // Send create room message
      broadcaster1.send(
        JSON.stringify({
          type: "create-room",
          userId: "broadcaster1",
          payload: {
            name: "Test Room",
          },
        }),
      );
    });

    broadcaster1.on("message", (data) => {
      const message = JSON.parse(data.toString());
      messages1.push(message);
      console.log("📨 B1 received:", message.type);

      if (message.type === "room-created") {
        console.log("✅ Room created successfully");

        console.log("✅ Room created successfully");
        console.log("🏠 Room ID:", message.roomId);

        // Create second broadcaster with the correct room ID
        const broadcaster2 = new WebSocket(
          `ws://localhost:3000/ws?userId=broadcaster2&roomId=${message.roomId}`,
        );

        let messages2 = [];

        broadcaster2.on("open", () => {
          console.log("✅ Broadcaster 2 connected");

          // Wait a bit for room to be created, then join
          setTimeout(() => {
            console.log("🚀 B2 joining room...");
            broadcaster2.send(
              JSON.stringify({
                type: "join-room",
                userId: "broadcaster2",
                roomId: message.roomId,
              }),
            );
          }, 1000);
        });

        broadcaster2.on("message", (data) => {
          const message = JSON.parse(data.toString());
          messages2.push(message);
          console.log("📨 B2 received:", message.type);

          if (messages2.length >= 3) {
            // Should have connected + error + user-joined + room state
            console.log("📊 Final Results:");
            console.log("- B1 messages:", messages1.length);
            console.log("- B2 messages:", messages2.length);

            const b1RoomState = messages1.find((m) => m.type === "room-state");
            const b2RoomState = messages2.find((m) => m.type === "room-state");

            if (b1RoomState && b2RoomState) {
              const b1Broadcasters = b1RoomState.payload.broadcasterCount;
              const b2Broadcasters = b2RoomState.payload.broadcasterCount;

              console.log("- B1 sees broadcasters:", b1Broadcasters);
              console.log("- B2 sees broadcasters:", b2Broadcasters);

              if (b1Broadcasters >= 1 && b2Broadcasters >= 1) {
                console.log("🎉 SUCCESS: Multi-broadcaster working!");
              } else {
                console.log("❌ FAIL: Broadcaster count incorrect");
              }
            } else {
              console.log("❌ FAIL: No room state messages");
            }

            broadcaster1.close();
            broadcaster2.close();
            resolve();
          }
        });

        broadcaster2.on("error", (error) => {
          console.log("❌ B2 error:", error.message);
          reject(error);
        });
      }
    });

    broadcaster1.on("error", (error) => {
      console.log("❌ B1 error:", error.message);
      reject(error);
    });
  });
}

testRoomCreation()
  .then(() => console.log("✅ Test completed"))
  .catch((error) => console.log("❌ Test failed:", error.message))
  .finally(() => process.exit(0));
