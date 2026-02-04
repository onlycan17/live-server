import fastify from "fastify";
import cors from "@fastify/cors";
import path from "path";
import { WebSocketServer } from "ws";
import { RoomService } from "../services/Room";
import { AuthService } from "../services/Auth";
import { WebSocketHandler } from "../services/WebSocketHandler";
import { MediasoupService } from "../services/MediasoupService";

export async function createServer() {
  // Create Fastify instance
  const server = fastify({
    logger: {
      level: "info",
      transport: {
        target: "pino-pretty",
        options: {
          translateTime: "HH:MM:ss Z",
          ignore: "pid,hostname",
        },
      },
    },
  });

  const corsOriginConfig = resolveCorsOrigin(process.env.CORS_ORIGIN);

  // Register CORS plugin
  await server.register(cors, {
    origin: corsOriginConfig,
    credentials: true,
  });

  // Serve static files for streaming test
  const publicDir = path.join(__dirname, "../../public");
  await server.register(import("@fastify/static"), {
    root: publicDir,
  });

  // Basic health check route
  server.get("/health", async () => {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  });

  // Initialize services
  const roomService = new RoomService();
  const authService = new AuthService(process.env.JWT_SECRET || "default-secret-key");

  // Initialize mediasoup service
  const mediasoupService = new MediasoupService(1); // Single worker for now
  await mediasoupService.initialize();

  // Create WebSocket server
  const wss = new WebSocketServer({
    server: server.server,
    path: process.env.WS_PATH || "/ws",
  });

  // Create WebSocket handler with mediasoup integration
  const wsHandler = new WebSocketHandler(wss, roomService, authService, mediasoupService);

  // Add server info route
  server.get("/server-info", async () => {
    return {
      status: "ok",
      websocketClients: wsHandler.getClientCount(),
      activeRooms: roomService.getActiveRooms().length,
      timestamp: new Date().toISOString(),
    };
  });

  console.log("📡 WebSocket server initialized at:", process.env.WS_PATH || "/ws");

  return server;
}

function resolveCorsOrigin(value: string | undefined): string[] | boolean {
  if (!value) {
    // When serving the public/ pages directly, allow same-origin by default.
    // For separate frontends, set CORS_ORIGIN explicitly.
    return true;
  }

  const trimmed = value.trim();
  if (trimmed === "*") {
    return true;
  }

  return trimmed
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}
