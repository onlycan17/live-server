const WebSocket = require("ws");

async function testMultiBroadcasterSimpleRoleChanges() {
  console.log("🔄 Testing Multi-Broadcaster with Simple Role Changes");

  const roomId = `simple-role-test-${Date.now()}`;

  // Create first broadcaster (room creator)
  const broadcaster1 = new WebSocket(
    `ws://localhost:3001/ws?userId=b1-${Date.now()}&roomId=${roomId}`,
  );

  return new Promise((resolve, reject) => {
    let b1Messages = [];
    let step = 0;

    broadcaster1.on("message", (data) => {
      const message = JSON.parse(data.toString());
      b1Messages.push(message);
      console.log(`📨 B1 received: ${message.type}`);

      if (message.type === "error") {
        console.log(`❌ B1 ERROR:`, message.error);
      }

      // Only count non-room-state messages for steps
      if (message.type !== "room-state" && message.type !== "connected") {
        step++;
        console.log(`📋 Step ${step}: B1 ${message.type}`);
      }

      switch (step) {
        case 1: // Room created
          if (message.type === "room-created") {
            console.log("✅ Room created by B1");
            console.log("🏠 Room ID:", message.roomId);

            // Join second broadcaster as viewer first
            setTimeout(() => {
              const broadcaster2 = new WebSocket(
                `ws://localhost:3001/ws?userId=${b2UserId}&roomId=${message.roomId}`,
              );

              broadcaster2.on("message", (data2) => {
                const msg2 = JSON.parse(data2.toString());
                console.log(`📨 B2 received: ${msg2.type}`);

                if (msg2.type === "error") {
                  console.log(`❌ B2 ERROR:`, msg2.error);
                  console.log("🔍 Error details:", JSON.stringify(msg2, null, 2));
                }

                if (msg2.type === "user-joined") {
                  console.log("✅ B2 joined as viewer");

                  // B2 switches to broadcaster
                  setTimeout(() => {
                    console.log("🔄 B2 switching to broadcaster...");
                    broadcaster2.send(
                      JSON.stringify({
                        type: "request-broadcaster-role",
                        userId: b2UserId,
                        payload: {
                          requestedRole: "broadcaster",
                        },
                      }),
                    );
                  }, 1000);
                } else if (
                  msg2.type === "broadcaster-role-changed" &&
                  msg2.payload.newRole === "broadcaster"
                ) {
                  console.log("✅ B2 switched to broadcaster");
                  console.log("📊 B2 role change payload:", JSON.stringify(msg2.payload, null, 2));

                  // Check final state
                  setTimeout(() => {
                    const finalB1State = b1Messages.find((m) => m.type === "room-state");
                    const finalB2State = b1Messages.find((m) => m.type === "room-state"); // B1 also gets this message

                    console.log("🎯 FINAL VALIDATION:");
                    console.log(
                      `- B1 sees ${finalB1State?.payload?.broadcasters?.length || 0} broadcasters`,
                    );
                    console.log(
                      "- B1 broadcasters list:",
                      JSON.stringify(finalB1State?.payload?.broadcasters || [], null, 2),
                    );
                    console.log(
                      "- B1 viewers list:",
                      JSON.stringify(finalB1State?.payload?.viewers || [], null, 2),
                    );

                    // Also check B2's final room state
                    setTimeout(() => {
                      broadcaster2.send(
                        JSON.stringify({
                          type: "get-room-state",
                          userId: b2UserId,
                          roomId: message.roomId,
                        }),
                      );
                    }, 500);

                    if (finalB1State?.payload?.broadcasters?.length === 2) {
                      console.log("🎉 SUCCESS: B1 sees 2 broadcasters correctly!");
                    } else {
                      console.log("❌ FAILURE: B1 broadcaster count incorrect");
                    }

                    // Cleanup
                    broadcaster1.close();
                    broadcaster2.close();
                    resolve();
                  }, 1000);
                }
              });
            }, 1000);
          }
          break;
      }
    });

    const b1UserId = "b1-" + Date.now();
    const b2UserId = "b2-" + Date.now();

    broadcaster1.on("open", () => {
      console.log("✅ Broadcaster 1 connected");
      broadcaster1.send(
        JSON.stringify({
          type: "create-room",
          userId: b1UserId,
          payload: {
            name: "Simple Role Test Room",
          },
        }),
      );
    });

    broadcaster1.on("error", (error) => reject(error));
    broadcaster1.on("close", () => console.log("🔌 B1 disconnected"));
  });
}

testMultiBroadcasterSimpleRoleChanges()
  .then(() => console.log("✅ Multi-broadcaster simple role changes test completed"))
  .catch((error) =>
    console.log("❌ Multi-broadcaster simple role changes test failed:", error.message),
  )
  .finally(() => process.exit(0));
