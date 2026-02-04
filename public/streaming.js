const WS_PATH = "/ws";

function waitForMessage(ws, predicate, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    console.log("⏳ Starting to wait for message with predicate:", predicate.toString());
    const timeout = setTimeout(() => {
      console.log("⏰ Timeout waiting for message");
      reject(new Error("WebSocket response timeout"));
    }, timeoutMs);

    function handler(event) {
      try {
        console.log("📨 Received message in waitForMessage:", event.data);
        const data = JSON.parse(event.data);
        console.log("📨 Parsed message data:", data);
        if (predicate(data)) {
          console.log("✅ Message matches predicate, resolving");
          clearTimeout(timeout);
          ws.removeEventListener("message", handler);
          resolve(data);
        } else {
          console.log("⚠️ Message doesn't match predicate");
        }
      } catch (error) {
        console.error("❌ Error parsing message in waitForMessage:", error);
        // ignore invalid messages
      }
    }

    ws.addEventListener("message", handler);
  });
}

export function connectWebSocket({ maxRetries = 3, retryDelay = 1000 } = {}) {
  return new Promise((resolve, reject) => {
    let retryCount = 0;
    let ws = null;

    const wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";

    function attemptConnection() {
      ws = new WebSocket(`${wsProtocol}://${window.location.host}${WS_PATH}`);

      ws.addEventListener("open", () => {
        console.log("🔌 WebSocket connection established to:", ws.url);
        console.log("🔌 WebSocket readyState:", ws.readyState);
        resolve(ws);
      });

      ws.addEventListener("error", (error) => {
        retryCount++;
        console.error(`❌ WebSocket connection attempt ${retryCount} failed:`, error);

        if (retryCount >= maxRetries) {
          reject(new Error(`WebSocket connection failed after ${maxRetries} attempts`));
        } else {
          console.log(
            `🔄 Retrying in ${retryDelay}ms... (Attempt ${retryCount + 1}/${maxRetries})`,
          );
          setTimeout(attemptConnection, retryDelay);
        }
      });

      ws.addEventListener("close", () => {
        console.log("🔌 WebSocket connection closed");
        // Don't automatically reconnect here - let the specific connection handlers manage reconnection
      });
    }

    attemptConnection();
  });
}

export function createFakeCameraStream() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  let tick = 0;

  function draw() {
    if (!ctx) {
      return;
    }
    ctx.fillStyle = "#121212";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#00e676";
    ctx.font = "28px sans-serif";
    ctx.fillText(`LIVE ${new Date().toLocaleTimeString()}`, 20, 60);
    ctx.fillStyle = "#ffd54f";
    ctx.fillRect(20 + (tick % 300), 120, 80, 80);
    tick += 4;
  }

  setInterval(draw, 200);
  draw();
  return canvas.captureStream(15);
}

export function stopMediaStream(stream) {
  stream.getTracks().forEach((track) => track.stop());
}

export async function requestCameraPermission() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access not supported");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: true,
    audio: true,
  });
  stopMediaStream(stream);
}

export async function listVideoInputDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    throw new Error("Camera device list not supported");
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === "videoinput");
}

export async function createCameraStream({ deviceId } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access not supported");
  }

  const constraints = deviceId
    ? { video: { deviceId: { exact: deviceId } }, audio: true }
    : { video: true, audio: true };

  return navigator.mediaDevices.getUserMedia(constraints);
}

export class MediasoupBroadcaster {
  constructor(ws) {
    this.ws = ws;
    this.peerConnection = null;
    this.currentRoomId = null;
    this.userId = null;
    this.localStream = null;
    this.isStreaming = false;
    this.pendingIceCandidates = [];
    this.heartbeatIntervalId = null;
    this.messageHandlersAttached = false;
    this.iceDisconnectedTimeoutId = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 2000;
    this.isReconnecting = false;
    this.errorHandlers = new Map();
  }

  async createRoom() {
    console.log("🏠 Starting room creation...");
    const userId = `broadcaster_${crypto.randomUUID()}`;
    console.log("👤 Generated user ID:", userId);
    this.userId = userId;

    const message = {
      type: "create-room",
      userId,
      payload: { name: "Live Stream Room" },
    };
    console.log("📤 Sending create-room message:", message);

    this.ws.send(JSON.stringify(message));

    console.log("⏳ Waiting for room-created response...");
    const response = await waitForMessage(this.ws, (data) => data.type === "room-created");
    console.log("🏠 Received room-created response:", response);
    this.currentRoomId = response.roomId;
    console.log("💾 Stored room ID:", this.currentRoomId);
    this.startHeartbeat();
    return response.roomId;
  }

  startHeartbeat() {
    if (this.heartbeatIntervalId) {
      return;
    }

    this.heartbeatIntervalId = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        return;
      }

      if (!this.userId || !this.currentRoomId) {
        return;
      }

      this.ws.send(
        JSON.stringify({
          type: "heartbeat",
          userId: this.userId,
          roomId: this.currentRoomId,
        }),
      );
    }, 10000);
  }

  stopHeartbeat() {
    if (!this.heartbeatIntervalId) {
      return;
    }
    window.clearInterval(this.heartbeatIntervalId);
    this.heartbeatIntervalId = null;
  }

  async setupCameraStream(deviceId) {
    try {
      this.localStream = deviceId
        ? await createCameraStream({ deviceId })
        : await createCameraStream();

      console.log("📹 Camera stream setup completed");
      return this.localStream;
    } catch (error) {
      console.error("❌ Failed to setup camera stream:", error);
      throw error;
    }
  }

  async setupFakeCameraStream() {
    try {
      console.log("🎭 About to call createFakeCameraStream...");
      console.log("🎭 this in setupFakeCameraStream:", this);
      const stream = await createFakeCameraStream();
      console.log("🎭 createFakeCameraStream returned:", !!stream);
      this.localStream = stream;
      console.log("🎭 this.localStream set to:", !!this.localStream);
      console.log("🎭 Fake camera stream setup completed");
      return this.localStream;
    } catch (error) {
      console.error("❌ Failed to setup fake camera stream:", error);
      throw error;
    }
  }

  async startBroadcast() {
    console.log("🚀 startBroadcast() called");
    console.log("🏠 Current room ID:", this.currentRoomId);
    console.log("📹 Local stream available:", !!this.localStream);

    if (!this.currentRoomId) {
      throw new Error("Room not created");
    }

    if (!this.userId) {
      throw new Error("User not initialized");
    }

    if (!this.localStream) {
      throw new Error("No camera stream available");
    }

    try {
      // WebRTC 피어 연결 생성
      console.log("🔗 Creating WebRTC peer connection...");
      this.peerConnection = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      });
      console.log("✅ WebRTC peer connection created");

      // 로컬 스트림 트랙 추가
      console.log("📹 Adding local stream tracks to peer connection...");
      this.localStream.getTracks().forEach((track) => {
        this.peerConnection.addTrack(track, this.localStream);
      });
      console.log("✅ Local stream tracks added");

      // ICE candidate 처리
      this.peerConnection.addEventListener("icecandidate", (event) => {
        if (event.candidate) {
          console.log("🧊 ICE candidate generated");
          const candidate =
            typeof event.candidate.toJSON === "function"
              ? event.candidate.toJSON()
              : event.candidate;
          this.ws.send(
            JSON.stringify({
              type: "ice-candidate",
              userId: this.userId,
              roomId: this.currentRoomId,
              payload: { candidate },
            }),
          );
        }
      });

      // 연결 상태 모니터링
      this.peerConnection.addEventListener("connectionstatechange", () => {
        console.log("🔗 Peer connection state:", this.peerConnection.connectionState);
      });

      this.peerConnection.addEventListener("iceconnectionstatechange", () => {
        console.log("🧊 ICE connection state:", this.peerConnection.iceConnectionState);
      });

      // 메시지 핸들러 설정
      console.log("🔧 Setting up message handlers...");
      this.setupMessageHandlers();
      console.log("✅ Message handlers set up");

      // WebRTC offer 생성
      console.log("📡 Creating WebRTC offer...");
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      console.log("✅ WebRTC offer created and set as local description");

      // 서버로 offer 전송
      console.log("📤 Sending offer to server...");
      this.ws.send(
        JSON.stringify({
          type: "offer",
          userId: this.userId,
          roomId: this.currentRoomId,
          payload: { sdp: offer.sdp },
        }),
      );
      console.log("✅ Offer sent to server");

      this.isStreaming = true;
      console.log("🚀 Broadcast started successfully");
      return this.peerConnection;
    } catch (error) {
      console.error("❌ Failed to start broadcast:", error);
      throw error;
    }
  }

  setupMessageHandlers() {
    if (this.messageHandlersAttached) {
      return;
    }
    this.messageHandlersAttached = true;
    this.ws.addEventListener("message", async (event) => {
      try {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case "answer":
            if (data.payload?.sdp && this.peerConnection) {
              // 늦게 도착한 answer가 이전 연결/이전 offer에 대한 것일 수 있어,
              // 현재 상태가 have-local-offer가 아니면 무시합니다.
              if (this.peerConnection.signalingState !== "have-local-offer") {
                console.warn(
                  "⚠️ Ignoring answer in unexpected signalingState:",
                  this.peerConnection.signalingState,
                );
                break;
              }

              await this.peerConnection.setRemoteDescription({
                type: "answer",
                sdp: data.payload.sdp,
              });

              // remoteDescription이 설정되기 전에 도착한 ICE 후보를 반영합니다.
              if (this.pendingIceCandidates.length > 0) {
                const candidates = this.pendingIceCandidates;
                this.pendingIceCandidates = [];
                for (const candidate of candidates) {
                  await this.peerConnection.addIceCandidate(candidate);
                }
              }
              console.log("📥 Answer received and processed");
              this.reconnectAttempts = 0; // Reset reconnect attempts on success
            }
            break;

          case "ice-candidate":
            if (data.payload?.candidate && this.peerConnection) {
              if (this.peerConnection.remoteDescription) {
                await this.peerConnection.addIceCandidate(data.payload.candidate);
              } else {
                this.pendingIceCandidates.push(data.payload.candidate);
              }
            }
            break;

          case "error":
            console.error("❌ Server error:", data.error);
            this.handleConnectionError(new Error(data.error));
            break;

          case "user-error":
            console.error("❌ User connection error:", data.payload?.error);
            this.handleConnectionError(new Error(data.payload?.error));
            break;
        }
      } catch (error) {
        console.error("❌ Error handling message:", error);
        this.handleConnectionError(error);
      }
    });

    // WebSocket close event handling
    this.ws.addEventListener("close", () => {
      console.log("🔌 WebSocket closed for broadcaster");
      this.handleConnectionError(new Error("WebSocket connection closed"));
    });

    // WebSocket error event handling
    this.ws.addEventListener("error", (error) => {
      console.error("❌ WebSocket error for broadcaster:", error);
      this.handleConnectionError(error);
    });
  }

  /**
   * Handle connection errors and attempt reconnection
   */
  handleConnectionError(error) {
    console.error("❌ Connection error:", error);

    this.errorHandlers.forEach((handler, eventType) => {
      try {
        handler(error, eventType);
      } catch (handlerError) {
        console.error("❌ Error in error handler:", handlerError);
      }
    });

    if (!this.isReconnecting && this.reconnectAttempts < this.maxReconnectAttempts) {
      this.attemptReconnection();
    } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error("❌ Max reconnection attempts reached. Giving up.");
      this.emitReconnectionFailed(error);
    }
  }

  /**
   * Attempt to reconnect with exponential backoff
   */
  async attemptReconnection() {
    if (this.isReconnecting) return;

    this.isReconnecting = true;
    this.reconnectAttempts++;

    const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
    console.log(
      `🔄 Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms...`,
    );

    setTimeout(async () => {
      try {
        await this.reconnect();
        this.isReconnecting = false;
        this.reconnectAttempts = 0;
        console.log("✅ Reconnection successful");
        this.emitReconnected();
      } catch (reconnectError) {
        console.error("❌ Reconnection failed:", reconnectError);
        this.isReconnecting = false;

        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          this.handleConnectionError(reconnectError);
        } else {
          this.emitReconnectionFailed(reconnectError);
        }
      }
    }, delay);
  }

  /**
   * Reconnect to the room
   */
  async reconnect() {
    if (!this.currentRoomId) {
      throw new Error("Cannot reconnect - no room ID available");
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        this.peerConnection.addTrack(track, this.localStream);
      });
    }

    this.setupPeerConnectionEventListeners();

    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);

    this.ws.send(
      JSON.stringify({
        type: "offer",
        userId: this.userId,
        roomId: this.currentRoomId,
        payload: { sdp: offer.sdp },
      }),
    );

    console.log("📤 Reconnection offer sent");
  }

  /**
   * Setup peer connection event listeners
   */
  setupPeerConnectionEventListeners() {
    if (!this.peerConnection) return;

    this.peerConnection.addEventListener("icecandidate", (event) => {
      if (event.candidate) {
        const candidate =
          typeof event.candidate.toJSON === "function" ? event.candidate.toJSON() : event.candidate;
        this.ws.send(
          JSON.stringify({
            type: "ice-candidate",
            userId: this.userId,
            roomId: this.currentRoomId,
            payload: { candidate },
          }),
        );
      }
    });

    this.peerConnection.addEventListener("connectionstatechange", () => {
      console.log("🔗 Peer connection state:", this.peerConnection.connectionState);
      this.isStreaming = this.peerConnection.connectionState === "connected";
    });

    this.peerConnection.addEventListener("iceconnectionstatechange", () => {
      const state = this.peerConnection.iceConnectionState;
      console.log("🧊 ICE connection state:", state);

      if (state === "connected" || state === "completed") {
        if (this.iceDisconnectedTimeoutId) {
          window.clearTimeout(this.iceDisconnectedTimeoutId);
          this.iceDisconnectedTimeoutId = null;
        }
        return;
      }

      // 일시적인 네트워크 흔들림은 잠깐 기다리고, 계속 끊겨 있으면 재연결합니다.
      if (state === "disconnected") {
        if (this.iceDisconnectedTimeoutId) {
          return;
        }
        this.iceDisconnectedTimeoutId = window.setTimeout(() => {
          this.iceDisconnectedTimeoutId = null;
          const current = this.peerConnection?.iceConnectionState;
          if (current === "disconnected") {
            this.handleConnectionError(new Error("ICE connection disconnected"));
          }
        }, 5000);
        return;
      }

      // 실패는 즉시 재연결을 시도합니다.
      if (state === "failed") {
        if (this.iceDisconnectedTimeoutId) {
          window.clearTimeout(this.iceDisconnectedTimeoutId);
          this.iceDisconnectedTimeoutId = null;
        }
        this.handleConnectionError(new Error("ICE connection failed"));
      }
    });
  }

  /**
   * Register an error handler
   */
  onError(eventType, handler) {
    this.errorHandlers.set(eventType, handler);
  }

  /**
   * Remove an error handler
   */
  offError(eventType) {
    this.errorHandlers.delete(eventType);
  }

  /**
   * Emit reconnection failed event
   */
  emitReconnectionFailed(error) {
    const event = new CustomEvent("reconnection-failed", { detail: { error } });
    window.dispatchEvent(event);
  }

  /**
   * Emit reconnection success event
   */
  emitReconnected() {
    const event = new CustomEvent("reconnected");
    window.dispatchEvent(event);
  }

  stopBroadcast() {
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }

    this.isStreaming = false;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
    if (this.iceDisconnectedTimeoutId) {
      window.clearTimeout(this.iceDisconnectedTimeoutId);
      this.iceDisconnectedTimeoutId = null;
    }
    this.stopHeartbeat();
    console.log("⏹️ Broadcast stopped");
  }

  getStatus() {
    return {
      isConnected: this.peerConnection?.connectionState === "connected",
      isStreaming: this.isStreaming,
      hasStream: !!this.localStream,
      roomId: this.currentRoomId,
    };
  }
}

export function createBroadcaster(ws) {
  const broadcaster = new MediasoupBroadcaster(ws);

  return {
    createRoom: () => broadcaster.createRoom(),
    setupCameraStream: (deviceId) => broadcaster.setupCameraStream(deviceId),
    setupFakeCameraStream: () => broadcaster.setupFakeCameraStream(),
    startBroadcast: () => broadcaster.startBroadcast(),
    stopBroadcast: () => broadcaster.stopBroadcast(),
    getStatus: () => broadcaster.getStatus(),
    get localStream() {
      return broadcaster.localStream;
    },
    get currentRoomId() {
      return broadcaster.currentRoomId;
    },
    get ws() {
      return broadcaster.ws;
    },
    get isStreaming() {
      return broadcaster.isStreaming;
    },
  };
}

export class MediasoupViewer {
  constructor(ws, { onStream } = {}) {
    this.ws = ws;
    this.onStream = onStream;
    this.peerConnection = null;
    this.currentRoomId = null;
    this.userId = null;
    this.remoteStream = null;
    this.isConnected = false;
    this.pendingIceCandidates = [];
    this.heartbeatIntervalId = null;
    this.messageHandlersAttached = false;
    this.iceDisconnectedTimeoutId = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 2000;
    this.isReconnecting = false;
    this.errorHandlers = new Map();
  }

  async joinRoom(roomId) {
    this.currentRoomId = roomId;
    const userId = `viewer_${crypto.randomUUID()}`;
    this.userId = userId;

    // WebRTC 피어 연결을 먼저 준비합니다.
    // (서버가 join-room 직후 cached offer를 보낼 수 있어, 핸들러/peerConnection이 늦으면 offer를 놓칠 수 있습니다.)
    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    // 원격 트랙 수신 핸들러
    this.peerConnection.addEventListener("track", (event) => {
      console.log("📺 Track received:", event.track.kind);

      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }

      this.remoteStream.addTrack(event.track);

      if (this.onStream) {
        this.onStream(this.remoteStream);
      }
    });

    // ICE candidate 처리
    this.peerConnection.addEventListener("icecandidate", (event) => {
      if (event.candidate) {
        const candidate =
          typeof event.candidate.toJSON === "function" ? event.candidate.toJSON() : event.candidate;
        this.ws.send(
          JSON.stringify({
            type: "ice-candidate",
            userId,
            roomId: this.currentRoomId,
            payload: { candidate },
          }),
        );
      }
    });

    // 연결 상태 모니터링
    this.peerConnection.addEventListener("connectionstatechange", () => {
      console.log("🔗 Peer connection state:", this.peerConnection.connectionState);
      this.isConnected = this.peerConnection.connectionState === "connected";
    });

    this.peerConnection.addEventListener("iceconnectionstatechange", () => {
      console.log("🧊 ICE connection state:", this.peerConnection.iceConnectionState);
    });

    // 메시지 핸들러를 먼저 붙여 offer race를 방지합니다.
    this.setupMessageHandlers();

    // 방 참여 요청
    this.ws.send(
      JSON.stringify({
        type: "join-room",
        userId,
        roomId,
      }),
    );

    // 방 참여 응답 대기
    await waitForMessage(this.ws, (data) => data.type === "user-joined" && data.userId === userId);

    this.startHeartbeat();

    console.log("👥 Viewer joined room:", roomId);
  }

  startHeartbeat() {
    if (this.heartbeatIntervalId) {
      return;
    }

    this.heartbeatIntervalId = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        return;
      }

      if (!this.userId || !this.currentRoomId) {
        return;
      }

      this.ws.send(
        JSON.stringify({
          type: "heartbeat",
          userId: this.userId,
          roomId: this.currentRoomId,
        }),
      );
    }, 10000);
  }

  stopHeartbeat() {
    if (!this.heartbeatIntervalId) {
      return;
    }
    window.clearInterval(this.heartbeatIntervalId);
    this.heartbeatIntervalId = null;
  }

  setupMessageHandlers() {
    if (this.messageHandlersAttached) {
      return;
    }
    this.messageHandlersAttached = true;
    this.ws.addEventListener("message", async (event) => {
      try {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case "offer":
            if (data.payload?.sdp && this.peerConnection) {
              await this.peerConnection.setRemoteDescription({
                type: "offer",
                sdp: data.payload.sdp,
              });

              // remoteDescription이 설정되기 전에 도착한 ICE 후보를 반영합니다.
              if (this.pendingIceCandidates.length > 0) {
                const candidates = this.pendingIceCandidates;
                this.pendingIceCandidates = [];
                for (const candidate of candidates) {
                  await this.peerConnection.addIceCandidate(candidate);
                }
              }

              const answer = await this.peerConnection.createAnswer();
              await this.peerConnection.setLocalDescription(answer);

              this.ws.send(
                JSON.stringify({
                  type: "answer",
                  userId: this.userId,
                  roomId: this.currentRoomId,
                  payload: { sdp: answer.sdp },
                }),
              );

              console.log("📤 Answer sent");
              this.reconnectAttempts = 0;
            }
            break;

          case "ice-candidate":
            if (data.payload?.candidate && this.peerConnection) {
              if (this.peerConnection.remoteDescription) {
                await this.peerConnection.addIceCandidate(data.payload.candidate);
              } else {
                this.pendingIceCandidates.push(data.payload.candidate);
              }
            }
            break;

          case "error":
            console.error("❌ Server error:", data.error);
            this.handleConnectionError(new Error(data.error));
            break;

          case "user-error":
            console.error("❌ User connection error:", data.payload?.error);
            this.handleConnectionError(new Error(data.payload?.error));
            break;
        }
      } catch (error) {
        console.error("❌ Error handling message:", error);
        this.handleConnectionError(error);
      }
    });

    // WebSocket close event handling
    this.ws.addEventListener("close", () => {
      console.log("🔌 WebSocket closed for viewer");
      this.handleConnectionError(new Error("WebSocket connection closed"));
    });

    // WebSocket error event handling
    this.ws.addEventListener("error", (error) => {
      console.error("❌ WebSocket error for viewer:", error);
      this.handleConnectionError(error);
    });
  }

  handleConnectionError(error) {
    console.error("❌ Connection error:", error);

    this.errorHandlers.forEach((handler, eventType) => {
      try {
        handler(error, eventType);
      } catch (handlerError) {
        console.error("❌ Error in error handler:", handlerError);
      }
    });

    if (!this.isReconnecting && this.reconnectAttempts < this.maxReconnectAttempts) {
      this.attemptReconnection();
    } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error("❌ Max reconnection attempts reached. Giving up.");
      this.emitReconnectionFailed(error);
    }
  }

  async attemptReconnection() {
    if (this.isReconnecting) return;

    this.isReconnecting = true;
    this.reconnectAttempts++;

    const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
    console.log(
      `🔄 Viewer attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms...`,
    );

    setTimeout(async () => {
      try {
        await this.reconnect();
        this.isReconnecting = false;
        this.reconnectAttempts = 0;
        console.log("✅ Viewer reconnection successful");
        this.emitReconnected();
      } catch (reconnectError) {
        console.error("❌ Viewer reconnection failed:", reconnectError);
        this.isReconnecting = false;

        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          this.handleConnectionError(reconnectError);
        } else {
          this.emitReconnectionFailed(reconnectError);
        }
      }
    }, delay);
  }

  async reconnect() {
    if (!this.currentRoomId) {
      throw new Error("Cannot reconnect - no room ID available");
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.peerConnection = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    this.setupPeerConnectionEventListeners();

    // 동일한 WS로 다시 join-room을 보내면 서버가 cached offer를 다시 보내줄 수 있습니다.
    if (!this.userId) {
      throw new Error("Cannot reconnect - no user ID available");
    }
    if (this.ws?.readyState !== WebSocket.OPEN) {
      throw new Error("Cannot reconnect - WebSocket not open");
    }
    this.ws.send(
      JSON.stringify({
        type: "join-room",
        userId: this.userId,
        roomId: this.currentRoomId,
      }),
    );
    await waitForMessage(
      this.ws,
      (data) => data.type === "user-joined" && data.userId === this.userId,
      8000,
    );

    console.log("📤 Viewer reconnection completed");
  }

  setupPeerConnectionEventListeners() {
    if (!this.peerConnection) return;

    this.peerConnection.addEventListener("track", (event) => {
      console.log("📺 Track received:", event.track.kind);

      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }

      this.remoteStream.addTrack(event.track);

      if (this.onStream) {
        this.onStream(this.remoteStream);
      }
    });

    this.peerConnection.addEventListener("icecandidate", (event) => {
      if (event.candidate) {
        const candidate =
          typeof event.candidate.toJSON === "function" ? event.candidate.toJSON() : event.candidate;
        this.ws.send(
          JSON.stringify({
            type: "ice-candidate",
            userId: this.userId,
            roomId: this.currentRoomId,
            payload: { candidate },
          }),
        );
      }
    });

    this.peerConnection.addEventListener("connectionstatechange", () => {
      console.log("🔗 Peer connection state:", this.peerConnection.connectionState);
      this.isConnected = this.peerConnection.connectionState === "connected";
    });

    this.peerConnection.addEventListener("iceconnectionstatechange", () => {
      const state = this.peerConnection.iceConnectionState;
      console.log("🧊 ICE connection state:", state);

      if (state === "connected" || state === "completed") {
        if (this.iceDisconnectedTimeoutId) {
          window.clearTimeout(this.iceDisconnectedTimeoutId);
          this.iceDisconnectedTimeoutId = null;
        }
        return;
      }

      if (state === "disconnected") {
        if (this.iceDisconnectedTimeoutId) {
          return;
        }
        this.iceDisconnectedTimeoutId = window.setTimeout(() => {
          this.iceDisconnectedTimeoutId = null;
          const current = this.peerConnection?.iceConnectionState;
          if (current === "disconnected") {
            this.handleConnectionError(new Error("ICE connection disconnected"));
          }
        }, 5000);
        return;
      }

      if (state === "failed") {
        if (this.iceDisconnectedTimeoutId) {
          window.clearTimeout(this.iceDisconnectedTimeoutId);
          this.iceDisconnectedTimeoutId = null;
        }
        this.handleConnectionError(new Error("ICE connection failed"));
      }
    });
  }

  onError(eventType, handler) {
    this.errorHandlers.set(eventType, handler);
  }

  offError(eventType) {
    this.errorHandlers.delete(eventType);
  }

  emitReconnectionFailed(error) {
    const event = new CustomEvent("viewer-reconnection-failed", { detail: { error } });
    window.dispatchEvent(event);
  }

  emitReconnected() {
    const event = new CustomEvent("viewer-reconnected");
    window.dispatchEvent(event);
  }

  disconnect() {
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((track) => track.stop());
      this.remoteStream = null;
    }

    this.isConnected = false;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
    if (this.iceDisconnectedTimeoutId) {
      window.clearTimeout(this.iceDisconnectedTimeoutId);
      this.iceDisconnectedTimeoutId = null;
    }
    this.stopHeartbeat();
    console.log("🔌 Viewer disconnected");
  }

  getStatus() {
    return {
      isConnected: this.isConnected,
      hasStream: !!this.remoteStream,
      roomId: this.currentRoomId,
      connectionState: this.peerConnection?.connectionState,
      iceConnectionState: this.peerConnection?.iceConnectionState,
    };
  }
}

export function createViewer(ws, options = {}) {
  const viewer = new MediasoupViewer(ws, options);

  return {
    joinRoom: (roomId) => viewer.joinRoom(roomId),
    disconnect: () => viewer.disconnect(),
    getStatus: () => viewer.getStatus(),
  };
}
