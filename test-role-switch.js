const WebSocket = require("ws");

async function testRoleSwitching() {
  console.log("🔄 Testing Role Switching");

  const roomId = `role-test-${Date.now()}`;

  // Create a client and initial room
  const client = new WebSocket(`ws://localhost:3000/ws?userId=role-switcher&roomId=${roomId}`);

  return new Promise((resolve, reject) => {
    let messages = [];

    client.on("open", () => {
      console.log("✅ Client connected");

      // Create room first
      client.send(
        JSON.stringify({
          type: "create-room",
          userId: "role-switcher",
          payload: {
            name: "Role Test Room",
          },
        }),
      );
    });

    client.on("message", (data) => {
      const message = JSON.parse(data.toString());
      messages.push(message);
      console.log("📨 Received:", message.type);

      if (message.type === "error") {
        console.log("❌ ERROR:", message.error);
        console.log("Error details:", JSON.stringify(message, null, 2));
      }

      if (message.type === "room-state") {
        console.log("📊 ROOM STATE:", JSON.stringify(message.payload, null, 2));
      }

      if (message.type === "room-created") {
        console.log("✅ Room created, waiting a moment...");
        console.log("📊 Current room state:", JSON.stringify(message.payload, null, 2));

        // User is already a broadcaster (room creator), so switch to viewer first
        setTimeout(() => {
          console.log("🔄 Switching from broadcaster to viewer...");
          client.send(
            JSON.stringify({
              type: "request-broadcaster-role",
              userId: "role-switcher",
              payload: {
                requestedRole: "viewer",
              },
            }),
          );
        }, 1000);
      } else if (
        message.type === "broadcaster-role-changed" &&
        message.payload.newRole === "viewer"
      ) {
        console.log("✅ Role switched to viewer");

        // Switch back to broadcaster
        setTimeout(() => {
          console.log("🔄 Switching back to broadcaster...");
          client.send(
            JSON.stringify({
              type: "request-broadcaster-role",
              userId: "role-switcher",
              payload: {
                requestedRole: "broadcaster",
              },
            }),
          );
        }, 1000);
      } else if (
        message.type === "broadcaster-role-changed" &&
        message.payload.newRole === "broadcaster" &&
        messages.length > 3
      ) {
        console.log("✅ Role switched back to broadcaster");
        console.log("🎉 Role switching test completed successfully!");
        client.close();
        resolve();
      }
    });

    client.on("error", (error) => {
      console.log("❌ Client error:", error.message);
      reject(error);
    });

    client.on("close", () => {
      console.log("🔌 Client disconnected");
    });
  });
}

testRoleSwitching()
  .then(() => console.log("✅ Role switching test completed"))
  .catch((error) => console.log("❌ Role switching test failed:", error.message))
  .finally(() => process.exit(0));
