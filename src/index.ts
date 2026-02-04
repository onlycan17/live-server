import dotenv from "dotenv";
import { createServer } from "./server";

// Load environment variables
dotenv.config();

const PORT = resolvePort(process.env.PORT, 3001);
// External access requires binding to all interfaces.
// Default to 0.0.0.0 so other devices on the network can connect.
const HOST = process.env.HOST ?? "0.0.0.0";

function resolvePort(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid PORT value: ${value}`);
  }

  return parsed;
}

async function main() {
  try {
    // Create and start the server
    const server = await createServer();

    // Start HTTP server
    await server.listen({
      port: PORT,
      host: HOST,
    });

    console.log(`🚀 Live streaming server running at http://${HOST}:${PORT}`);
    console.log(`📡 WebSocket available at ws://${HOST}:${PORT}/ws`);
    console.log("ℹ️  For LAN access, open http://<your-lan-ip>:" + PORT + " in another device");
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Received SIGINT, shutting down gracefully...");
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("\n🛑 Received SIGTERM, shutting down gracefully...");
  process.exit(0);
});

// Start the server
main().catch(console.error);
