import { Server, WebSocket } from "ws";
import { RoomService } from "./Room";
import { AuthService } from "./Auth";
import { MediasoupService } from "./MediasoupService";
import { WebRtcHandler } from "./WebRtcHandler";
import { ChatService } from "./ChatService";
import { SignalingMessage, User } from "../types";
import { ErrorHandler, withRetry, ERROR_CODES, ErrorContext } from "../utils/ErrorHandler";
import { Logger, createComponentLogger } from "../utils/Logger";
import { createConfiguredLogger } from "../utils/LoggingConfig";

export class WebSocketHandler {
  private wss: Server;
  private roomService: RoomService;
  private authService: AuthService;
  private mediasoupService: MediasoupService;
  private webRtcHandler: WebRtcHandler;
  private chatService!: ChatService;
  private errorHandler: ErrorHandler = ErrorHandler.getInstance();
  private logger: Logger;
  private clients: Map<WebSocket, { userId: string; roomId: string; lastActivity: number }> =
    new Map();
  private offerCache: Map<string, SignalingMessage> = new Map();
  private connectionTimeout: number = 120000;

  constructor(
    wss: Server,
    roomService: RoomService,
    authService: AuthService,
    mediasoupService: MediasoupService,
  ) {
    this.wss = wss;
    this.roomService = roomService;
    this.authService = authService;
    this.mediasoupService = mediasoupService;
    this.webRtcHandler = new WebRtcHandler(mediasoupService);
    this.chatService = new ChatService();

    const configuredLogger = createConfiguredLogger();
    this.logger = createComponentLogger("WebSocketHandler", configuredLogger.getConfig());

    this.logger.info("WebSocketHandler initialized");
    this.setupWebSocketServer();
    this.startConnectionTimeoutChecker();
  }

  private startConnectionTimeoutChecker() {
    setInterval(() => {
      const now = Date.now();
      const timeoutClients: WebSocket[] = [];

      this.clients.forEach((clientInfo, ws) => {
        if (now - clientInfo.lastActivity > this.connectionTimeout) {
          timeoutClients.push(ws);
        }
      });

      timeoutClients.forEach((ws) => {
        console.log(`⏰ Closing idle connection for user: ${this.getClientUserId(ws)}`);
        ws.close(1000, "Connection timeout");
      });
    }, 10000);
  }

  /**
   * WebSocket 서버를 설정합니다.
   */
  private setupWebSocketServer() {
    this.wss.on("connection", (ws: WebSocket, request) => {
      console.log("🔗 Raw request URL:", request.url);

      // Parse URL parameters from connection request
      const url = new URL(`http://localhost${request.url}`);
      const userId = url.searchParams.get("userId") || `user_${Date.now()}`;
      const roomId = url.searchParams.get("roomId");

      console.log("🔗 New WebSocket connection established from:", ws.readyState);
      console.log("🔗 Total connected clients:", this.clients.size + 1);
      console.log("🔗 User ID:", userId, "Room ID:", roomId);
      console.log("🔗 URL params parsed successfully");

      // 클라이언트 연결 종료 시 처리
      ws.on("close", () => {
        this.handleDisconnect(ws);
      });

      // 에러 발생 시 처리
      ws.on("error", (error) => {
        console.error("❌ WebSocket error:", error);

        // 클라이언트 정보 가져오기
        const clientInfo = this.clients.get(ws);
        if (clientInfo?.roomId && clientInfo.userId) {
          // 방에 있는 다른 클라이언트에게 에러 알림
          this.broadcastToRoom(clientInfo.roomId, {
            type: "user-error",
            userId: clientInfo.userId,
            roomId: clientInfo.roomId,
            payload: {
              error: "WebSocket connection error",
              message: `User ${clientInfo.userId} experienced a connection error`,
            },
          });
        }

        this.handleDisconnect(ws);
      });

      // 메시지 수신 시 처리
      ws.on("message", (data: Buffer) => {
        const clientInfo = this.clients.get(ws);
        if (clientInfo) {
          clientInfo.lastActivity = Date.now();
          this.clients.set(ws, clientInfo);
        }

        console.log("📨 Received WebSocket message:", data.toString());
        try {
          this.handleMessage(ws, data);
        } catch (error) {
          console.error("❌ Error handling message:", error);
          this.sendMessage(ws, {
            type: "error",
            userId: this.getClientUserId(ws),
            error: "Message processing failed",
          });
        }
      });

      // 연결 성공 응답
      this.sendMessage(ws, {
        type: "connected",
        userId: "system",
        message: "Connected to live streaming server",
      });

      // If room ID provided, try to auto-join the room
      if (roomId) {
        const room = this.roomService.getRoom(roomId);
        if (room) {
          const autoJoinMessage: SignalingMessage = {
            type: "join-room",
            userId,
            roomId,
          };

          console.log("🚀 Auto-joining existing room:", roomId);
          this.handleJoinRoom(ws, autoJoinMessage).catch((error) => {
            console.error("❌ Auto-join failed:", error);
          });
        } else {
          console.log("📝 Room not found, waiting for client to create or join manually");
        }
      }
    });
  }

  /**
   * WebSocket 메시지를 처리합니다.
   */
  private async handleMessage(ws: WebSocket, data: Buffer) {
    try {
      const message: SignalingMessage = JSON.parse(data.toString());

      // 인증 확인
      if (!message.userId) {
        this.sendMessage(ws, {
          type: "error",
          userId: "system",
          error: "User ID is required",
        });
        return;
      }

      // 메시지 타입별 처리
      switch (message.type) {
        case "create-room":
          await this.handleCreateRoom(ws, message);
          break;

        case "join-room":
          await this.handleJoinRoom(ws, message);
          break;

        case "leave-room":
          await this.handleLeaveRoom(ws, message);
          break;

        case "webrtc-transport-info":
          await this.handleWebRtcTransportInfo(ws, message);
          break;

        case "producer-create":
          await this.handleProducerCreate(ws, message);
          break;

        case "consumer-create":
          await this.handleConsumerCreate(ws, message);
          break;

        case "offer":
        case "answer":
        case "ice-candidate":
          await this.handleSignalingMessage(ws, message);
          break;

        case "room-closed":
          await this.handleRoomClosed(ws, message);
          break;

        case "chat-message":
          await this.handleChatMessage(ws, message);
          break;

        case "chat-typing":
          await this.handleChatTyping(ws, message);
          break;

        case "request-broadcaster-role":
          await this.handleRequestBroadcasterRole(ws, message);
          break;

        case "stream-selected":
          await this.handleStreamSelected(ws, message);
          break;

        case "heartbeat":
          // Keep-alive signal from client. We already update lastActivity on message receipt.
          break;

        default:
          console.warn("⚠️ Unknown message type:", message.type);
          this.sendMessage(ws, {
            type: "error",
            userId: message.userId,
            error: `Unknown message type: ${message.type}`,
          });
      }
    } catch (error) {
      console.error("❌ Error parsing message:", error);
      this.sendMessage(ws, {
        type: "error",
        userId: "system",
        error: "Invalid message format",
      });
    }
  }

  /**
   * 방 상태를 모든 클라이언트에게 브로드캐스트합니다.
   */
  private broadcastRoomState(roomId: string) {
    const room = this.roomService.getRoom(roomId);
    if (!room) return;

    const roomStateMessage: SignalingMessage = {
      type: "room-state",
      userId: "system",
      roomId,
      payload: {
        id: room.id,
        name: room.name,
        isActive: room.isActive,
        broadcasters: Array.from(room.broadcasters.values()),
        viewers: Array.from(room.viewers.values()),
        broadcasterCount: room.broadcasters.size,
        viewerCount: room.viewers.size,
      },
    };

    // For room state, always broadcast to everyone including the sender
    this.broadcastToRoom(roomId, roomStateMessage, undefined);
  }

  /**
   * 방 생성 요청을 처리합니다.
   */
  private async handleCreateRoom(ws: WebSocket, message: SignalingMessage) {
    console.log("🔨 handleCreateRoom called:", message);
    const { userId, payload } = message;

    // 새 방 생성
    const room = this.roomService.createRoom(payload?.name);
    console.log("🏠 Room created:", room);

    // 사용자를 방송자로 참여시킴
    const user: User = {
      id: userId,
      name: payload?.name || `Broadcaster_${userId.substring(0, 8)}`,
      role: "broadcaster",
      connectedAt: new Date(),
    };

    const success = this.roomService.joinRoom(room.id, user);
    console.log("👥 User joined room:", success);

    if (success) {
      // 클라이언트 정보 저장
      this.clients.set(ws, { userId, roomId: room.id, lastActivity: Date.now() });
      console.log("📋 Client stored in clients map");

      // 방 생성 성공 응답
      const response: SignalingMessage = {
        type: "room-created",
        userId,
        roomId: room.id,
        payload: {
          id: room.id,
          name: room.name,
          isActive: room.isActive,
        },
      };
      console.log("📤 Sending room-created response:", response);
      this.sendMessage(ws, response);

      // 방 상태 브로드캐스트
      this.broadcastRoomState(room.id);

      console.log(`🏠 Room created: ${room.id} by user: ${userId}`);
    } else {
      console.log("❌ Failed to join room");
      this.sendMessage(ws, {
        type: "error",
        userId,
        error: "Failed to create room",
      });
    }
  }

  /**
   * 방 참여 요청을 처리합니다.
   */
  private async handleJoinRoom(ws: WebSocket, message: SignalingMessage) {
    const { userId, roomId } = message;

    if (!roomId) {
      this.sendMessage(ws, {
        type: "error",
        userId,
        error: "Room ID is required",
      });
      return;
    }

    const room = this.roomService.getRoom(roomId);
    if (!room) {
      this.sendMessage(ws, {
        type: "error",
        userId,
        error: "Room not found",
      });
      return;
    }

    // 사용자 생성 (시청자)
    const user: User = {
      id: userId,
      name: `Viewer_${userId.substring(0, 8)}`,
      role: "viewer",
      connectedAt: new Date(),
    };

    const success = this.roomService.joinRoom(roomId, user);

    if (success) {
      // 클라이언트 정보 저장
      this.clients.set(ws, { userId, roomId, lastActivity: Date.now() });

      // WebRTC 피어 생성
      const peer = await this.webRtcHandler.createPeer(ws, roomId, userId, user.role);
      if (!peer) {
        this.sendMessage(ws, {
          type: "error",
          userId,
          error: "Failed to create WebRTC peer",
        });
        return;
      }

      // 방 참여 성공 응답
      this.sendMessage(ws, {
        type: "user-joined",
        userId,
        roomId,
        payload: {
          ...this.roomService.getRoomInfo(roomId),
          webrtcReady: true,
        },
      });

      // 방에 있는 다른 모든 클라이언트에게 새 사용자 알림
      this.broadcastToRoom(
        roomId,
        {
          type: "user-joined",
          userId,
          roomId,
          payload: { userName: user.name, role: user.role },
        },
        ws,
      );

      // 방 상태 브로드캐스트
      this.broadcastRoomState(roomId);

      // Send cached offer to newly joined viewer if available
      const cachedOffer = this.offerCache.get(roomId);
      if (cachedOffer) {
        console.log(`🎁 Sending cached offer to viewer ${userId} in room ${roomId}`);
        this.sendMessage(ws, cachedOffer);
      }

      console.log(`👥 User ${userId} joined room: ${roomId} as ${user.role}`);
    } else {
      this.sendMessage(ws, {
        type: "error",
        userId,
        error: "Failed to join room",
      });
    }
  }

  /**
   * 방 퇴장 요청을 처리합니다.
   */
  private async handleLeaveRoom(ws: WebSocket, message: SignalingMessage) {
    const { userId, roomId } = message;

    if (roomId) {
      this.roomService.leaveRoom(roomId, userId);

      const remainingClients = this.getClientsInRoom(roomId);
      if (remainingClients === 0) {
        this.offerCache.delete(roomId);
        console.log(`🗑️ Cleared offer cache for empty room: ${roomId}`);
      }

      // 방에 있는 다른 모든 클라이언트에게 사용자 퇴장 알림
      this.broadcastToRoom(
        roomId,
        {
          type: "user-left",
          userId,
          roomId,
          payload: { message: `User ${userId} left the room` },
        },
        ws,
      );

      console.log(`👋 User ${userId} left room: ${roomId}, remaining clients: ${remainingClients}`);
    }

    // 클라이언트 정보 제거
    this.clients.delete(ws);
  }

  /**
   * WebRTC 트랜스포트 정보를 처리합니다.
   */
  private async handleWebRtcTransportInfo(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);
    if (!clientInfo?.roomId) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Not in any room",
      });
      return;
    }

    const peer = this.webRtcHandler.getPeer(ws);
    if (!peer) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "WebRTC peer not found",
      });
      return;
    }

    try {
      const transportInfo = await this.webRtcHandler.getTransportInfo(peer);
      this.sendMessage(ws, {
        type: "webrtc-transport-info",
        userId: message.userId,
        roomId: clientInfo.roomId,
        payload: transportInfo,
      });
    } catch (error) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Failed to get transport info",
      });
    }
  }

  /**
   * 프로듀서 생성 요청을 처리합니다.
   */
  private async handleProducerCreate(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);
    if (!clientInfo?.roomId) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Not in any room",
      });
      return;
    }

    const peer = this.webRtcHandler.getPeer(ws);
    if (!peer) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "WebRTC peer not found",
      });
      return;
    }

    try {
      const { track, rtpParameters } = message.payload || {};
      if (!track || !rtpParameters) {
        this.sendMessage(ws, {
          type: "error",
          userId: message.userId,
          error: "Track and RTP parameters are required",
        });
        return;
      }

      const producer = await this.webRtcHandler.createProducer(peer, track, rtpParameters);
      if (producer) {
        this.sendMessage(ws, {
          type: "producer-created",
          userId: message.userId,
          roomId: clientInfo.roomId,
          payload: {
            producerId: producer.id,
            kind: producer.kind,
          },
        });

        // 방의 다른 모든 시청자에게 새 프로듀서 알림
        this.broadcastToRoom(
          clientInfo.roomId,
          {
            type: "producer-available",
            userId: message.userId,
            roomId: clientInfo.roomId,
            payload: {
              producerId: producer.id,
              kind: producer.kind,
              userId: message.userId,
            },
          },
          ws,
        );
      } else {
        this.sendMessage(ws, {
          type: "error",
          userId: message.userId,
          error: "Failed to create producer",
        });
      }
    } catch (error) {
      console.error("❌ Producer creation failed:", error);
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Producer creation failed",
      });
    }
  }

  /**
   * 컨슈머 생성 요청을 처리합니다.
   */
  private async handleConsumerCreate(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);
    if (!clientInfo?.roomId) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Not in any room",
      });
      return;
    }

    const peer = this.webRtcHandler.getPeer(ws);
    if (!peer) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "WebRTC peer not found",
      });
      return;
    }

    try {
      const { producerId, rtpCapabilities } = message.payload || {};
      if (!producerId || !rtpCapabilities) {
        this.sendMessage(ws, {
          type: "error",
          userId: message.userId,
          error: "Producer ID and RTP capabilities are required",
        });
        return;
      }

      const consumer = await this.webRtcHandler.createConsumer(peer, producerId, rtpCapabilities);
      if (consumer) {
        this.sendMessage(ws, {
          type: "consumer-created",
          userId: message.userId,
          roomId: clientInfo.roomId,
          payload: {
            consumerId: consumer.id,
            producerId,
            kind: consumer.kind,
            rtpParameters: consumer.rtpParameters,
          },
        });
      } else {
        this.sendMessage(ws, {
          type: "error",
          userId: message.userId,
          error: "Failed to create consumer",
        });
      }
    } catch (error) {
      console.error("❌ Consumer creation failed:", error);
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Consumer creation failed",
      });
    }
  }

  /**
   * 시그널링 메시지(WebRTC offer/answer/ice-candidate)를 처리합니다.
   */
  private async handleSignalingMessage(ws: WebSocket, message: SignalingMessage) {
    try {
      const clientInfo = this.clients.get(ws);

      if (!clientInfo?.roomId) {
        this.sendMessage(ws, {
          type: "error",
          userId: message.userId,
          error: "Not in any room",
        });
        return;
      }

      console.log(`📨 Received signaling message from ${clientInfo.userId}:`, message.type);
      console.log(
        `🏠 Room ID: ${clientInfo.roomId}, Total clients in room: ${this.getClientsInRoom(clientInfo.roomId)}`,
      );

      // Log all clients in this room for debugging
      const roomClients: { userId: string; role?: string }[] = [];
      this.clients.forEach((info, clientWs) => {
        if (info.roomId === clientInfo.roomId && clientWs.readyState === WebSocket.OPEN) {
          roomClients.push({
            userId: info.userId,
            role: info.userId === clientInfo.userId ? "sender" : "recipient",
          });
        }
      });
      console.log(`🔍 Clients in room ${clientInfo.roomId}:`, roomClients);

      // Cache offers for late-joining viewers
      if (message.type === "offer") {
        console.log(`💾 Caching offer for room ${clientInfo.roomId}`);
        this.offerCache.set(clientInfo.roomId, message);
      }

      // 같은 방에 있는 다른 모든 클라이언트에게 메시지 전달
      this.broadcastToRoom(clientInfo.roomId, message, ws);
    } catch (error) {
      console.error("❌ Signaling message handling failed:", error);
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Signaling message handling failed",
      });
    }
  }

  private async handleChatMessage(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);

    if (!clientInfo?.roomId) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Not in any room",
      });
      return;
    }

    const { content } = message.payload || {};
    if (!content || typeof content !== "string" || content.trim().length === 0) {
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Message content is required",
      });
      return;
    }

    // 채팅 메시지 생성 및 저장
    const chatMessage = this.chatService.addMessage(clientInfo.roomId, {
      userId: clientInfo.userId,
      userName: message.payload?.userName || clientInfo.userId,
      roomId: clientInfo.roomId,
      content: content.trim(),
      type: "text",
      role: message.payload?.role || "viewer",
    });

    // 채팅 메시지 방에 브로드캐스트
    this.broadcastToRoom(clientInfo.roomId, {
      type: "chat-message",
      userId: clientInfo.userId,
      roomId: clientInfo.roomId,
      payload: {
        id: chatMessage.id,
        userName: chatMessage.userName,
        content: chatMessage.content,
        timestamp: chatMessage.timestamp.toISOString(),
        role: chatMessage.role,
      },
    });

    console.log(`💬 Chat message from ${chatMessage.userName}: ${content}`);
  }

  private async handleChatTyping(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);

    if (!clientInfo?.roomId) {
      return;
    }

    const { isTyping, userName } = message.payload || {};
    if (typeof isTyping !== "boolean") {
      return;
    }

    // 타이핑 표시기 업데이트
    this.chatService.updateTypingIndicator(
      clientInfo.roomId,
      clientInfo.userId,
      userName || clientInfo.userId,
      isTyping,
    );

    // 타이핑 표시기 방에 브로드캐스트 (제외한 클라이언트에게만)
    this.broadcastToRoom(
      clientInfo.roomId,
      {
        type: "chat-typing",
        userId: clientInfo.userId,
        roomId: clientInfo.roomId,
        payload: {
          userName: userName || clientInfo.userId,
          isTyping,
        },
      },
      ws,
    );
  }

  private async handleRequestBroadcasterRole(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);
    if (!clientInfo?.roomId) {
      this.logger.error("Role switch request failed: user not in room", null, {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo?.roomId,
        metadata: { action: "role-switch", requestedRole: message.payload?.requestedRole },
      });
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Not in any room",
      });
      return;
    }

    const room = this.roomService.getRoom(clientInfo.roomId);
    if (!room) {
      this.logger.error("Role switch request failed: room not found", null, {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: { action: "role-switch" },
      });
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Room not found",
      });
      return;
    }

    const { requestedRole } = message.payload || {};
    if (!requestedRole || (requestedRole !== "broadcaster" && requestedRole !== "viewer")) {
      this.logger.error("Invalid role requested", null, {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "role-switch",
          requestedRole,
          validRoles: ["broadcaster", "viewer"],
        },
      });
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "Invalid role requested",
      });
      return;
    }

    const currentUser =
      Array.from(room.broadcasters.values()).find((u) => u.id === message.userId) ||
      Array.from(room.viewers.values()).find((u) => u.id === message.userId);

    if (!currentUser) {
      this.logger.error("User not found in room", null, {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "role-switch",
          userId: message.userId,
        },
      });
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: "User not found in room",
      });
      return;
    }

    if (currentUser.role === requestedRole) {
      this.logger.warn("User already has requested role", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "role-switch",
          currentRole: currentUser.role,
          requestedRole,
        },
      });
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        error: `Already has ${requestedRole} role`,
      });
      return;
    }

    this.logger.info("Role switch request received", {
      correlationId: message.userId,
      userId: message.userId,
      roomId: clientInfo.roomId,
      metadata: {
        action: "role-switch",
        currentRole: currentUser.role,
        requestedRole,
        roomInfo: {
          broadcasterCount: room.broadcasters.size,
          viewerCount: room.viewers.size,
        },
      },
    });

    // Create context for retry logic
    const context: ErrorContext = {
      userId: message.userId,
      roomId: clientInfo.roomId,
      operation: "role-switch",
      attempt: 1,
      maxAttempts: 3,
    };

    try {
      await withRetry(async (retryContext: ErrorContext) => {
        this.logger.info("Executing role switch", {
          correlationId: message.userId,
          userId: message.userId,
          roomId: clientInfo.roomId,
          metadata: {
            action: "role-switch",
            currentRole: currentUser.role,
            requestedRole,
            attempt: retryContext.attempt,
          },
        });
        return this.executeRoleSwitch(
          room,
          currentUser,
          requestedRole,
          ws,
          clientInfo,
          retryContext,
        );
      }, context);

      this.logger.info("Role switch completed successfully", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "role-switch",
          fromRole: currentUser.role,
          toRole: requestedRole,
        },
      });

      // Send success response
      this.sendMessage(ws, {
        type: "broadcaster-role-approved",
        userId: message.userId,
        roomId: clientInfo.roomId,
        payload: {
          success: true,
          newRole: requestedRole,
          message: "Role switch completed successfully",
        },
      });

      // Broadcast role change to room
      this.broadcastToRoom(
        clientInfo.roomId,
        {
          type: "broadcaster-role-changed",
          userId: message.userId,
          roomId: clientInfo.roomId,
          payload: {
            oldRole: currentUser.role,
            newRole: requestedRole,
            message: `User ${message.userId} switched from ${currentUser.role} to ${requestedRole}`,
          },
        },
        ws,
      );

      // Update room state
      this.broadcastRoomState(clientInfo.roomId);
    } catch (error: any) {
      this.logger.error("Role switch failed", error, {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "role-switch",
          currentRole: currentUser.role,
          requestedRole,
          error: error.message,
        },
      });

      // Send error response
      this.sendMessage(ws, {
        type: "error",
        userId: message.userId,
        roomId: clientInfo.roomId,
        error: error.message || "Role switch failed",
      });
    }
  }

  /**
   * Execute role switching operation with retry logic
   */
  private async executeRoleSwitch(
    room: any,
    currentUser: User,
    requestedRole: string,
    ws: WebSocket,
    clientInfo: { userId: string; roomId: string; lastActivity: number },
    context: ErrorContext,
  ): Promise<boolean> {
    const oldRole = currentUser.role;

    if (requestedRole === "broadcaster") {
      if (room.viewers.has(currentUser.id)) {
        room.viewers.delete(currentUser.id);
        currentUser.role = "broadcaster";
        room.broadcasters.set(currentUser.id, currentUser);
      } else {
        throw this.errorHandler.createRoleSwitchError(
          "User is not a viewer, cannot switch to broadcaster",
          ERROR_CODES.INVALID_ROLE,
          context,
          false,
          "medium",
        );
      }
    } else {
      if (room.broadcasters.has(currentUser.id)) {
        room.broadcasters.delete(currentUser.id);
        currentUser.role = "viewer";
        room.viewers.set(currentUser.id, currentUser);
      } else {
        throw this.errorHandler.createRoleSwitchError(
          "User is not a broadcaster, cannot switch to viewer",
          ERROR_CODES.INVALID_ROLE,
          context,
          false,
          "medium",
        );
      }
    }

    // Update client activity timestamp
    const updatedClientInfo = { ...clientInfo, lastActivity: Date.now() };
    this.clients.set(ws, updatedClientInfo);

    // Broadcast role change to all room participants
    this.broadcastToRoom(clientInfo.roomId!, {
      type: "broadcaster-role-changed",
      userId: clientInfo.userId,
      roomId: clientInfo.roomId!,
      payload: {
        userName: currentUser.name || currentUser.id,
        oldRole,
        newRole: requestedRole,
      },
    });

    // Synchronize room state across all connected clients
    this.broadcastRoomState(clientInfo.roomId!);

    return true;
  }

  private async handleStreamSelected(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);
    if (!clientInfo?.roomId) {
      this.logger.warn("Stream selection failed: user not in room", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo?.roomId,
        metadata: { action: "stream-selection" },
      });
      return;
    }

    const { selectedProducers } = message.payload || {};
    if (!Array.isArray(selectedProducers)) {
      this.logger.warn("Stream selection failed: invalid selectedProducers", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: { action: "stream-selection", selectedProducers },
      });
      return;
    }

    this.logger.info("Stream selection started", {
      correlationId: message.userId,
      userId: message.userId,
      roomId: clientInfo.roomId,
      metadata: {
        action: "stream-selection",
        selectedProducers,
        producerCount: selectedProducers.length,
      },
    });

    // 클라이언트의 선택 정보 저장 (나중에 컨슈머 생성 시 사용)
    const peer = this.webRtcHandler.getPeer(ws);
    if (peer) {
      // 선택된 프로듀서 정보를 피어에 저장
      peer.selectedProducers = selectedProducers;
      this.logger.debug("Stream selection info saved to peer", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo.roomId,
        metadata: { action: "stream-selection", peerUserId: peer.userId },
      });
    }

    // 다른 클라이언트에게 스트림 선택 알림 (UI 업데이트용)
    this.broadcastToRoom(
      clientInfo.roomId,
      {
        type: "stream-selected",
        userId: message.userId,
        roomId: clientInfo.roomId,
        payload: {
          selectedProducers,
          userId: message.userId,
        },
      },
      ws,
    );

    this.logger.info("Stream selection completed", {
      correlationId: message.userId,
      userId: message.userId,
      roomId: clientInfo.roomId,
      metadata: {
        action: "stream-selection",
        selectedProducers,
        producerCount: selectedProducers.length,
      },
    });
  }

  /**
   * 방 닫기 요청을 처리합니다.
   */
  private async handleRoomClosed(ws: WebSocket, message: SignalingMessage) {
    const clientInfo = this.clients.get(ws);

    if (clientInfo?.roomId) {
      const roomId = clientInfo.roomId;

      this.logger.info("Room closure request received", {
        correlationId: message.userId,
        userId: message.userId,
        roomId,
        metadata: {
          action: "room-closure",
          clientUserId: clientInfo.userId,
          initiatorUserId: message.userId,
        },
      });

      // 방 닫기
      this.roomService.closeRoom(roomId);

      this.offerCache.delete(roomId);
      this.logger.info("Offer cache cleared for room", {
        correlationId: message.userId,
        userId: message.userId,
        roomId,
        metadata: { action: "room-closure", clearedCache: true },
      });

      // 방에 있던 모든 클라이언트에게 알림
      this.broadcastToRoom(roomId, {
        type: "room-closed",
        userId: message.userId,
        roomId,
        payload: { message: `Room ${roomId} has been closed` },
      });

      this.logger.info("Room closed successfully", {
        correlationId: message.userId,
        userId: message.userId,
        roomId,
        metadata: {
          action: "room-closure",
          initiatorUserId: message.userId,
          closedBy: clientInfo.userId,
        },
      });
    } else {
      this.logger.warn("Room closure request failed: user not in room", {
        correlationId: message.userId,
        userId: message.userId,
        roomId: clientInfo?.roomId,
        metadata: { action: "room-closure", failed: true },
      });
    }

    // 클라이언트 정보 제거
    this.clients.delete(ws);
  }

  /**
   * 클라이언트 연결 종료를 처리합니다.
   */
  private async handleDisconnect(ws: WebSocket) {
    const clientInfo = this.clients.get(ws);

    if (clientInfo?.roomId && clientInfo.userId) {
      this.logger.info("User disconnect started", {
        correlationId: clientInfo.userId,
        userId: clientInfo.userId,
        roomId: clientInfo.roomId,
        metadata: {
          action: "disconnect",
          timestamp: Date.now(),
          readyState: ws.readyState,
        },
      });

      try {
        // WebRTC 피어 정리
        await this.webRtcHandler.cleanupPeer(ws);
        this.logger.debug("WebRTC peer cleanup completed", {
          correlationId: clientInfo.userId,
          userId: clientInfo.userId,
          roomId: clientInfo.roomId,
          metadata: { action: "disconnect", cleanup: "webrtc-peer" },
        });

        // 방에서 사용자 퇴장 처리
        this.roomService.leaveRoom(clientInfo.roomId, clientInfo.userId);
        this.logger.debug("Room service leaveRoom completed", {
          correlationId: clientInfo.userId,
          userId: clientInfo.userId,
          roomId: clientInfo.roomId,
          metadata: { action: "disconnect", cleanup: "room-service" },
        });

        // 방에 있는 다른 모든 클라이언트에게 알림
        this.broadcastToRoom(clientInfo.roomId, {
          type: "user-left",
          userId: clientInfo.userId,
          roomId: clientInfo.roomId,
          payload: { message: `User ${clientInfo.userId} disconnected` },
        });

        this.logger.info("User disconnect completed successfully", {
          correlationId: clientInfo.userId,
          userId: clientInfo.userId,
          roomId: clientInfo.roomId,
          metadata: { action: "disconnect", completed: true },
        });
      } catch (error: any) {
        this.logger.error("User disconnect failed", error, {
          correlationId: clientInfo.userId,
          userId: clientInfo.userId,
          roomId: clientInfo.roomId,
          metadata: {
            action: "disconnect",
            error: error.message || "Unknown error",
            errorStack: error.stack,
          },
        });
      }
    } else if (clientInfo) {
      this.logger.warn("Partial disconnect: missing userId", {
        correlationId: clientInfo.userId || "unknown",
        userId: clientInfo.userId || "unknown",
        roomId: clientInfo.roomId,
        metadata: {
          action: "disconnect",
          readyState: ws.readyState,
          hasRoomId: !!clientInfo.roomId,
          hasUserId: !!clientInfo.userId,
        },
      });
    }

    // 클라이언트 정보 제거
    this.clients.delete(ws);
    this.logger.debug("Client entry removed from connection map", {
      correlationId: clientInfo?.userId || "unknown",
      userId: clientInfo?.userId || "unknown",
      roomId: clientInfo?.roomId,
      metadata: { action: "disconnect", cleanup: "client-entry" },
    });
  }

  /**
   * 특정 방에 있는 모든 클라이언트에게 메시지를 전송합니다.
   */
  private broadcastToRoom(roomId: string, message: SignalingMessage, excludeWs?: WebSocket) {
    const broadcastStartTime = Date.now();
    let broadcastCount = 0;
    const roomClients: string[] = [];
    const failedClients: string[] = [];

    this.logger.debug("Broadcast operation started", {
      correlationId: message.userId || "system",
      userId: message.userId || "system",
      roomId,
      metadata: {
        action: "broadcast",
        messageType: message.type,
        excludeUser: excludeWs ? this.getClientUserId(excludeWs) : "none",
        roomClientCount: Array.from(this.clients.values()).filter((c) => c.roomId === roomId)
          .length,
      },
    });

    this.clients.forEach((clientInfo, ws) => {
      if (clientInfo.roomId === roomId && ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
        roomClients.push(clientInfo.userId);

        try {
          this.sendMessage(ws, message);
          broadcastCount++;

          this.logger.debug("Message sent to client", {
            correlationId: message.userId || clientInfo.userId,
            userId: message.userId || "system",
            roomId,
            metadata: {
              action: "broadcast",
              messageType: message.type,
              targetUserId: clientInfo.userId,
              readyState: ws.readyState,
              attempt: broadcastCount,
            },
          });
        } catch (error: any) {
          failedClients.push(clientInfo.userId);
          this.logger.warn("Failed to send message to client", {
            correlationId: message.userId || clientInfo.userId,
            userId: message.userId || "system",
            roomId,
            metadata: {
              action: "broadcast",
              messageType: message.type,
              targetUserId: clientInfo.userId,
              error: error.message || "Unknown error",
              readyState: ws.readyState,
            },
          });
        }
      }
    });

    const broadcastDuration = Date.now() - broadcastStartTime;

    this.logger.info("Broadcast operation completed", {
      correlationId: message.userId || "system",
      userId: message.userId || "system",
      roomId,
      metadata: {
        action: "broadcast",
        messageType: message.type,
        successfulSends: broadcastCount,
        failedSends: failedClients.length,
        totalRoomClients: roomClients.length,
        broadcastDuration,
        targetClients: roomClients,
        failedClients: failedClients,
        excludeUser: excludeWs ? this.getClientUserId(excludeWs) : "none",
      },
    });

    // Debug: Check if broadcaster is in the room
    const broadcasterInRoom = Array.from(this.clients.values()).find(
      (client) => client.roomId === roomId && client.userId === message.userId,
    );
    this.logger.debug("Broadcast debug info", {
      correlationId: message.userId || "system",
      userId: message.userId || "system",
      roomId,
      metadata: {
        action: "broadcast-debug",
        messageType: message.type,
        broadcasterInRoom: !!broadcasterInRoom,
        broadcasterUserId: message.userId,
        totalClientsInRoom: Array.from(this.clients.values()).filter((c) => c.roomId === roomId)
          .length,
      },
    });
  }

  /**
   * 특정 클라이언트에게 메시지를 전송합니다.
   */
  private sendMessage(ws: WebSocket, message: SignalingMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * 클라이언트의 사용자 ID를 가져옵니다.
   */
  private getClientUserId(ws: WebSocket): string {
    const clientInfo = this.clients.get(ws);
    return clientInfo?.userId || "unknown";
  }

  /**
   * 연결된 클라이언트 수를 반환합니다.
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * 특정 방에 있는 클라이언트 수를 반환합니다.
   */
  private getClientsInRoom(roomId: string): number {
    let count = 0;
    this.clients.forEach((clientInfo, ws) => {
      if (clientInfo.roomId === roomId && ws.readyState === WebSocket.OPEN) {
        count++;
      }
    });
    return count;
  }

  /**
   * 특정 방의 연결된 클라이언트 수를 반환합니다.
   */
  getRoomClientCount(roomId: string): number {
    let count = 0;
    this.clients.forEach((clientInfo) => {
      if (clientInfo.roomId === roomId) {
        count++;
      }
    });
    return count;
  }
}
