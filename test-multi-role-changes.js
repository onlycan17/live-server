const WebSocket = require("ws");

async function testMultiBroadcasterWithRoleChanges() {
  console.log("🔄 Testing Multi-Broadcaster with Role Changes");

  const roomId = `multi-role-test-${Date.now()}`;

  const broadcaster1 = new WebSocket(
    `ws://localhost:3000/ws?userId=b1-${Date.now()}&roomId=${roomId}`,
  );
  const broadcaster2 = new WebSocket(
    `ws://localhost:3000/ws?userId=b2-${Date.now()}&roomId=${roomId}`,
  );
  const viewer1 = new WebSocket(`ws://localhost:3000/ws?userId=v1-${Date.now()}&roomId=${roomId}`);

  console.log("🏠 Using room ID:", roomId);

  return new Promise((resolve, reject) => {
    let b1Messages = [];
    let b2Messages = [];
    let v1Messages = [];
    let step = 0;

    const handleMessage = (client, messagesArray, clientName) => {
      return (data) => {
        const message = JSON.parse(data.toString());
        messagesArray.push(message);
        console.log(`📨 ${clientName} received: ${message.type}`);

        if (message.type === "error") {
          console.log(`❌ ${clientName} ERROR:`, message.error);
        }

        // Test logic
        if (
          message.type !== "room-state" &&
          message.type !== "connected" &&
          message.type !== "user-joined"
        ) {
          step++;
          console.log(`📋 Step ${step}: ${clientName} ${message.type}`);
        }

        switch (step) {
          case 1: // B1 creates room
            if (message.type === "room-created") {
              console.log("✅ Room created by B1");
            }
            break;

          case 2: // B2 joins as viewer
            if (client === broadcaster2 && message.type === "user-joined") {
              console.log("✅ B2 joined as viewer");
              setTimeout(() => {
                console.log("🔄 B2 switching to broadcaster...");
                broadcaster2.send(
                  JSON.stringify({
                    type: "request-broadcaster-role",
                    userId: "b2-" + Date.now(),
                    payload: {
                      requestedRole: "broadcaster",
                    },
                  }),
                );
              }, 1000);
            }
            break;

          case 3: // B2 switches to broadcaster
            if (
              client === broadcaster2 &&
              message.type === "broadcaster-role-changed" &&
              message.payload.newRole === "broadcaster"
            ) {
              console.log("✅ B2 switched to broadcaster");

              // Check room state after B2 role change
              setTimeout(() => {
                console.log("📊 Checking room state after B2 role change...");

                const b1State = b1Messages.find((m) => m.type === "room-state");
                const b2State = b2Messages.find((m) => m.type === "room-state");

                if (b1State && b1State.payload.broadcasters.length === 2) {
                  console.log("✅ B1 sees 2 broadcasters correctly (itself + B2)");
                } else {
                  console.log("❌ B1 broadcaster count incorrect");
                }

                // V1 should join now
                setTimeout(() => {
                  console.log("🔄 V1 joining as viewer...");
                  viewer1.send(
                    JSON.stringify({
                      type: "join-room",
                      userId: "v1-" + Date.now(),
                      roomId: actualRoomId,
                    }),
                  );
                }, 1000);
              }, 1000);
            }
            break;

          case 4: // V1 joins as viewer
            if (client === viewer1 && message.type === "user-joined") {
              console.log("✅ V1 joined as viewer");

              setTimeout(() => {
                console.log("🔄 V1 switching to broadcaster...");
                viewer1.send(
                  JSON.stringify({
                    type: "request-broadcaster-role",
                    userId: "v1-" + Date.now(),
                    payload: {
                      requestedRole: "broadcaster",
                    },
                  }),
                );
              }, 1000);
            }
            break;

          case 5: // V1 switches to broadcaster
            if (
              client === viewer1 &&
              message.type === "broadcaster-role-changed" &&
              message.payload.newRole === "broadcaster"
            ) {
              console.log("✅ V1 switched to broadcaster");

              // Final validation
              setTimeout(() => {
                const finalB1State = b1Messages.find((m) => m.type === "room-state");
                const finalB2State = b2Messages.find((m) => m.type === "room-state");
                const finalV1State = v1Messages.find((m) => m.type === "room-state");

                console.log("🎯 FINAL VALIDATION:");
                console.log(
                  `- B1 sees ${finalB1State?.payload?.broadcasters?.length || 0} broadcasters`,
                );
                console.log(
                  `- B2 sees ${finalB2State?.payload?.broadcasters?.length || 0} broadcasters`,
                );
                console.log(
                  `- V1 sees ${finalV1State?.payload?.broadcasters?.length || 0} broadcasters`,
                );

                // All should see 3 broadcasters total
                if (
                  finalB1State?.payload?.broadcasters?.length === 3 &&
                  finalB2State?.payload?.broadcasters?.length === 3 &&
                  finalV1State?.payload?.broadcasters?.length === 3
                ) {
                  console.log("🎉 SUCCESS: All users see 3 broadcasters after role changes!");
                } else {
                  console.log("❌ FAILURE: Not all users see correct broadcaster count");
                }

                // Cleanup
                broadcaster1.close();
                broadcaster2.close();
                viewer1.close();
                resolve();
              }, 1000);
            }
            break;
        }

        // Test logic
        step++;
        switch (step) {
          case 1: // B1 creates room
            if (message.type === "room-created") {
              console.log("✅ Room created by B1");
            }
            break;

          case 2: // B2 joins as viewer and switches to broadcaster
            if (client === broadcaster2 && message.type === "user-joined") {
              console.log("✅ B2 joined as viewer, switching to broadcaster...");
              setTimeout(() => {
                broadcaster2.send(
                  JSON.stringify({
                    type: "request-broadcaster-role",
                    userId: "b2-" + Date.now(),
                    payload: {
                      requestedRole: "broadcaster",
                    },
                  }),
                );
              }, 1000);
            }
            break;

          case 3: // V1 joins as viewer
            if (client === viewer1 && message.type === "user-joined") {
              console.log("✅ V1 joined as viewer");

              // Check room state after role changes
              setTimeout(() => {
                console.log("📊 Checking final room state...");

                // Verify B1 sees 2 broadcasters (itself + B2)
                const b1State = b1Messages.find((m) => m.type === "room-state");
                const b2State = b2Messages.find((m) => m.type === "room-state");
                const v1State = v1Messages.find((m) => m.type === "room-state");

                if (b1State && b1State.payload.broadcasters.length === 2) {
                  console.log("✅ B1 sees 2 broadcasters correctly");
                } else {
                  console.log("❌ B1 broadcaster count incorrect");
                }

                if (b2State && b2State.payload.broadcasters.length === 2) {
                  console.log("✅ B2 sees 2 broadcasters correctly");
                } else {
                  console.log("❌ B2 broadcaster count incorrect");
                }

                if (v1State && v1State.payload.broadcasters.length === 2) {
                  console.log("✅ V1 sees 2 broadcasters correctly");
                } else {
                  console.log("❌ V1 broadcaster count incorrect");
                }

                // Test V1 switching to broadcaster
                setTimeout(() => {
                  console.log("🔄 V1 switching to broadcaster...");
                  viewer1.send(
                    JSON.stringify({
                      type: "request-broadcaster-role",
                      userId: "v1-" + Date.now(),
                      payload: {
                        requestedRole: "broadcaster",
                      },
                    }),
                  );
                }, 1000);
              }, 1000);
            }
            break;

          case 4: // V1 switches to broadcaster
            if (
              client === viewer1 &&
              message.type === "broadcaster-role-changed" &&
              message.payload.newRole === "broadcaster"
            ) {
              console.log("✅ V1 switched to broadcaster");

              // Final validation
              setTimeout(() => {
                const finalB1State = b1Messages.find((m) => m.type === "room-state");
                const finalB2State = b2Messages.find((m) => m.type === "room-state");
                const finalV1State = v1Messages.find((m) => m.type === "room-state");

                console.log("🎯 FINAL VALIDATION:");
                console.log(
                  `- B1 sees ${finalB1State?.payload?.broadcasters?.length || 0} broadcasters`,
                );
                console.log(
                  `- B2 sees ${finalB2State?.payload?.broadcasters?.length || 0} broadcasters`,
                );
                console.log(
                  `- V1 sees ${finalV1State?.payload?.broadcasters?.length || 0} broadcasters`,
                );

                // All should see 3 broadcasters total
                if (
                  finalB1State?.payload?.broadcasters?.length === 3 &&
                  finalB2State?.payload?.broadcasters?.length === 3 &&
                  finalV1State?.payload?.broadcasters?.length === 3
                ) {
                  console.log("🎉 SUCCESS: All users see 3 broadcasters after role changes!");
                } else {
                  console.log("❌ FAILURE: Not all users see correct broadcaster count");
                }

                // Cleanup
                broadcaster1.close();
                broadcaster2.close();
                viewer1.close();
                resolve();
              }, 1000);
            }
            break;
        }
      };
    };

    broadcaster1.on("message", handleMessage(broadcaster1, b1Messages, "B1"));
    broadcaster2.on("message", handleMessage(broadcaster2, b2Messages, "B2"));
    viewer1.on("message", handleMessage(viewer1, v1Messages, "V1"));

    // Connection sequence
    let roomCreated = false;

    broadcaster1.on("open", () => {
      console.log("✅ Broadcaster 1 connected");
      broadcaster1.send(
        JSON.stringify({
          type: "create-room",
          userId: "b1-" + Date.now(),
          payload: {
            name: "Multi-Role Test Room",
          },
        }),
      );
    });

    broadcaster1.on("message", (data) => {
      const message = JSON.parse(data.toString());
      if (message.type === "room-created" && !roomCreated) {
        roomCreated = true;
        console.log("🏠 Room created, allowing others to join...");
        console.log("📋 Created room ID:", message.roomId);
        console.log("📋 Expected room ID:", roomId);

        // Use the actual room ID from the response instead of the generated one
        const actualRoomId = message.roomId;

        // After room is created, allow B2 and V1 to join
        setTimeout(() => {
          if (broadcaster2.readyState === WebSocket.OPEN) {
            broadcaster2.send(
              JSON.stringify({
                type: "join-room",
                userId: "b2-" + Date.now(),
                roomId: actualRoomId,
              }),
            );
          }

          if (viewer1.readyState === WebSocket.OPEN) {
            viewer1.send(
              JSON.stringify({
                type: "join-room",
                userId: "v1-" + Date.now(),
                roomId: actualRoomId,
              }),
            );
          }
        }, 1000);
      }
    });

    broadcaster2.on("open", () => {
      console.log("✅ Broadcaster 2 connected (waiting for room creation)");
      // Don't join immediately - wait for room creation signal
    });

    viewer1.on("open", () => {
      console.log("✅ Viewer 1 connected (waiting for room creation)");
      // Don't join immediately - wait for room creation signal
    });

    broadcaster1.on("error", (error) => reject(error));
    broadcaster2.on("error", (error) => reject(error));
    viewer1.on("error", (error) => reject(error));

    broadcaster1.on("close", () => console.log("🔌 B1 disconnected"));
    broadcaster2.on("close", () => console.log("🔌 B2 disconnected"));
    viewer1.on("close", () => console.log("🔌 V1 disconnected"));
  });
}

testMultiBroadcasterWithRoleChanges()
  .then(() => console.log("✅ Multi-broadcaster with role changes test completed"))
  .catch((error) =>
    console.log("❌ Multi-broadcaster with role changes test failed:", error.message),
  )
  .finally(() => process.exit(0));
