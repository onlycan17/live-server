// Basic Types
export interface User {
  id: string;
  name?: string;
  role: "broadcaster" | "viewer";
  connectedAt: Date;
}

export interface Room {
  id: string;
  name?: string;
  broadcasters: Map<string, User>;
  viewers: Map<string, User>;
  createdAt: Date;
  isActive: boolean;
  recording?: {
    enabled: boolean;
    startedAt?: Date;
    filePath?: string;
  };
}

// WebRTC Types
export interface PeerConnectionConfig {
  iceServers: RTCIceServer[];
  iceCandidatePoolSize?: number;
}

export interface WebRTCMessage {
  type: "offer" | "answer" | "ice-candidate" | "disconnect";
  sdp?: string;
  candidate?: RTCIceCandidateInit;
  userId: string;
}

// Signaling Message Types
export interface SignalingMessage {
  type:
    | "join-room"
    | "leave-room"
    | "create-room"
    | "room-created"
    | "user-joined"
    | "user-left"
    | "user-error"
    | "webrtc-transport-info"
    | "producer-create"
    | "consumer-create"
    | "producer-created"
    | "consumer-created"
    | "producer-available"
    | "offer"
    | "answer"
    | "ice-candidate"
    | "room-closed"
    | "error"
    | "chat-message"
    | "chat-history"
    | "chat-typing"
    | "request-broadcaster-role"
    | "broadcaster-role-requested"
    | "broadcaster-role-approved"
    | "broadcaster-role-denied"
    | "broadcaster-role-changed"
    | "stream-selected"
    | "heartbeat"
    | "connected"
    | "room-state";
  roomId?: string;
  userId: string;
  payload?: any;
  error?: string;
  message?: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  roomId: string;
  content: string;
  timestamp: Date;
  type: "text" | "system" | "action";
  role?: "broadcaster" | "viewer";
}

export interface TypingIndicator {
  userId: string;
  userName: string;
  roomId: string;
  isTyping: boolean;
  timestamp: Date;
}

export interface BroadcasterRoleRequest {
  userId: string;
  userName: string;
  roomId: string;
  requestedRole: "broadcaster" | "viewer";
  timestamp: Date;
}

export interface StreamSelection {
  userId: string;
  roomId: string;
  selectedProducers: string[]; // Array of producer IDs to subscribe to
  timestamp: Date;
}

// mediasoup Types
export interface MediaSoupRouter {
  router: any; // mediasoup Router instance
  workers: any[]; // mediasoup Worker instances
}

export interface Producer {
  id: string;
  kind: "audio" | "video";
  rtpParameters: any;
  appData: {
    userId: string;
    roomId: string;
  };
}

export interface Consumer {
  id: string;
  producerId: string;
  rtpParameters: any;
  appData: {
    userId: string;
    roomId: string;
  };
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Recording Types
export interface RecordingConfig {
  enabled: boolean;
  format: "mp4" | "mkv";
  outputDir: string;
  videoBitrate?: number;
  audioBitrate?: number;
}

// Server Config Types
export interface ServerConfig {
  port: number;
  host: string;
  wsPath: string;
  mediasoup: {
    workerCount: number;
    logLevel: "debug" | "warn" | "error";
  };
  recording: RecordingConfig;
  security: {
    jwtSecret: string;
    corsOrigin: string[];
  };
  stunTurn: {
    stunServers: string[];
    turnServers?: string[];
    turnUsername?: string;
    turnCredential?: string;
  };
}
