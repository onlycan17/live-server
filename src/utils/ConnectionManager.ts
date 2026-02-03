/**
 * Connection Recovery System
 * Handles WebSocket disconnections and automatic reconnection with state preservation
 */

import { Logger, createRoomLogger } from "./Logger.js";

export interface ConnectionConfig {
  maxReconnectAttempts: number;
  baseReconnectDelay: number;
  maxReconnectDelay: number;
  backoffFactor: number;
  connectionTimeout: number;
}

export interface ConnectionState {
  isConnected: boolean;
  reconnectAttempts: number;
  lastConnectedAt?: Date;
  disconnectedAt?: Date;
  reconnectCallbacks: Array<() => void>;
  errorCallbacks: Array<(error: Error) => void>;
}

export class ConnectionManager {
  private config: ConnectionConfig;
  private ws: WebSocket | null = null;
  private url: string;
  private state: ConnectionState;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private activityTimer: NodeJS.Timeout | null = null;
  private userId: string;
  private roomId: string;
  private messageQueue: any[] = [];
  private logger: Logger;

  constructor(url: string, userId: string, roomId: string, config: Partial<ConnectionConfig> = {}) {
    this.url = url;
    this.userId = userId;
    this.roomId = roomId;
    this.logger = createRoomLogger(userId, roomId);

    this.config = {
      maxReconnectAttempts: 5,
      baseReconnectDelay: 1000,
      maxReconnectDelay: 30000,
      backoffFactor: 2,
      connectionTimeout: 30000,
      ...config,
    };

    this.state = {
      isConnected: false,
      reconnectAttempts: 0,
      reconnectCallbacks: [],
      errorCallbacks: [],
    };

    this.logger.info("ConnectionManager initialized", {
      correlationId: this.userId,
      userId: this.userId,
      roomId: this.roomId,
      metadata: { config: this.config },
    });
  }

  /**
   * Connect to WebSocket server
   */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.logger.info("Attempting WebSocket connection", {
          correlationId: this.userId,
          userId: this.userId,
          roomId: this.roomId,
          metadata: { url: this.url },
        });

        this.ws = new WebSocket(this.url);

        this.setupEventHandlers();

        // Set connection timeout
        this.activityTimer = setTimeout(() => {
          if (!this.state.isConnected) {
            this.logger.warn("Connection timeout", {
              correlationId: this.userId,
              userId: this.userId,
              roomId: this.roomId,
            });
            this.handleConnectionError(new Error("Connection timeout"));
            reject(new Error("Connection timeout"));
          }
        }, this.config.connectionTimeout);

        resolve();
      } catch (error) {
        this.logger.error("Connection setup failed", error, {
          correlationId: this.userId,
          userId: this.userId,
          roomId: this.roomId,
        });
        this.handleConnectionError(error instanceof Error ? error : new Error(String(error)));
        reject(error);
      }
    });
  }

  /**
   * Setup WebSocket event handlers
   */
  private setupEventHandlers(): void {
    if (!this.ws) return;

    this.ws.onopen = () => {
      this.logger.info("WebSocket connection established", {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
      });
      this.state.isConnected = true;
      this.state.lastConnectedAt = new Date();
      this.state.reconnectAttempts = 0;
      this.state.disconnectedAt = undefined;

      // Clear connection timeout
      if (this.activityTimer) {
        clearTimeout(this.activityTimer);
        this.activityTimer = null;
      }

      // Send queued messages
      this.flushMessageQueue();

      // Notify connection callbacks
      this.state.reconnectCallbacks.forEach((callback) => callback());
      this.state.reconnectCallbacks = [];
    };

    this.ws.onclose = (event) => {
      this.logger.warn("WebSocket disconnected", {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { code: event.code, reason: event.reason },
      });
      this.handleDisconnection();
    };

    this.ws.onerror = (error) => {
      this.logger.error("WebSocket error", error, {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
      });
      this.handleConnectionError(error instanceof Error ? error : new Error("WebSocket error"));
    };

    this.ws.onmessage = (event) => {
      this.handleActivity();
      // Forward message to client
      if (this.onMessage) {
        this.onMessage(event.data);
      }
    };
  }

  /**
   * Handle disconnection and attempt reconnection
   */
  private handleDisconnection(): void {
    this.state.isConnected = false;
    this.state.disconnectedAt = new Date();

    this.logger.warn("Connection lost, attempting reconnection", {
      correlationId: this.userId,
      userId: this.userId,
      roomId: this.roomId,
      metadata: {
        reconnectAttempts: this.state.reconnectAttempts,
        maxAttempts: this.config.maxReconnectAttempts,
      },
    });

    // Clear any existing reconnect timer
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Don't reconnect if we've exceeded max attempts
    if (this.state.reconnectAttempts >= this.config.maxReconnectAttempts) {
      this.logger.error("Max reconnection attempts reached", null, {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { maxAttempts: this.config.maxReconnectAttempts },
      });
      return;
    }

    // Schedule reconnection
    this.scheduleReconnection();
  }

  /**
   * Schedule reconnection with exponential backoff
   */
  private scheduleReconnection(): void {
    const delay = Math.min(
      this.config.baseReconnectDelay *
        Math.pow(this.config.backoffFactor, this.state.reconnectAttempts),
      this.config.maxReconnectDelay,
    );

    this.logger.info(`Scheduling reconnection`, {
      correlationId: this.userId,
      userId: this.userId,
      roomId: this.roomId,
      metadata: {
        delay,
        attempt: this.state.reconnectAttempts + 1,
        maxAttempts: this.config.maxReconnectAttempts,
      },
    });

    this.reconnectTimer = setTimeout(() => {
      this.state.reconnectAttempts++;
      this.attemptReconnection();
    }, delay);
  }

  /**
   * Attempt reconnection
   */
  private async attemptReconnection(): Promise<void> {
    try {
      this.logger.info(`Attempting reconnection`, {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { attempt: this.state.reconnectAttempts },
      });
      await this.connect();
    } catch (error) {
      this.logger.error(`Reconnection failed`, error, {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { attempt: this.state.reconnectAttempts },
      });

      // Schedule next reconnection attempt
      if (this.state.reconnectAttempts < this.config.maxReconnectAttempts) {
        this.scheduleReconnection();
      }
    }
  }

  /**
   * Handle connection error
   */
  private handleConnectionError(error: Error): void {
    this.state.isConnected = false;

    // Notify error callbacks
    this.state.errorCallbacks.forEach((callback) => callback(error));
    this.state.errorCallbacks = [];
  }

  /**
   * Handle activity (reset timeout)
   */
  private handleActivity(): void {
    if (this.activityTimer) {
      clearTimeout(this.activityTimer);
      this.activityTimer = null;
    }

    this.activityTimer = setTimeout(() => {
      if (this.state.isConnected) {
        this.handleConnectionError(new Error("Connection timeout"));
      }
    }, this.config.connectionTimeout);
  }

  /**
   * Send message (queue if not connected)
   */
  send(message: any): boolean {
    if (this.state.isConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      this.logger.debug("Message sent", {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { queueSize: this.messageQueue.length },
      });
      return true;
    } else {
      // Queue message for later delivery
      this.messageQueue.push(message);
      this.logger.debug("Message queued", {
        correlationId: this.userId,
        userId: this.userId,
        roomId: this.roomId,
        metadata: { queueSize: this.messageQueue.length },
      });
      return false;
    }
  }

  /**
   * Send queued messages
   */
  private flushMessageQueue(): void {
    if (this.messageQueue.length === 0) return;

    this.logger.info(`Flushing message queue`, {
      correlationId: this.userId,
      userId: this.userId,
      roomId: this.roomId,
      metadata: { queueSize: this.messageQueue.length },
    });

    const messagesToSend = [...this.messageQueue];
    this.messageQueue = [];

    messagesToSend.forEach((message) => {
      if (this.state.isConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(message));
      } else {
        // If connection failed, put message back in queue
        this.messageQueue.unshift(message);
      }
    });
  }

  /**
   * Disconnect gracefully
   */
  disconnect(): void {
    this.logger.info("Graceful disconnect initiated", {
      correlationId: this.userId,
      userId: this.userId,
      roomId: this.roomId,
    });

    // Clear timers
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.activityTimer) {
      clearTimeout(this.activityTimer);
      this.activityTimer = null;
    }

    // Close WebSocket connection
    if (this.ws) {
      this.ws.close(1000, "Graceful disconnect");
      this.ws = null;
    }

    // Clear message queue
    this.messageQueue = [];

    // Reset state
    this.state.isConnected = false;
    this.state.reconnectAttempts = 0;
    this.state.disconnectedAt = undefined;
  }

  /**
   * Add connection callback
   */
  onConnected(callback: () => void): void {
    this.state.reconnectCallbacks.push(callback);
  }

  /**
   * Add error callback
   */
  onError(callback: (error: Error) => void): void {
    this.state.errorCallbacks.push(callback);
  }

  /**
   * Get current connection state
   */
  getState(): ConnectionState {
    return { ...this.state };
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.state.isConnected;
  }

  /**
   * Get reconnection attempts
   */
  getReconnectAttempts(): number {
    return this.state.reconnectAttempts;
  }

  /**
   * Get message queue size
   */
  getQueueSize(): number {
    return this.messageQueue.length;
  }

  // Message handler - to be overridden by client
  protected onMessage?(data: string): void;
}

/**
 * Factory function to create connection manager with room-aware URL
 */
export function createRoomConnectionManager(
  userId: string,
  roomId: string,
  wsUrl: string = "ws://localhost:3000/ws",
  config?: Partial<ConnectionConfig>,
): ConnectionManager {
  const url = `${wsUrl}?userId=${userId}&roomId=${roomId}`;
  return new ConnectionManager(url, userId, roomId, config);
}

/**
 * Enhanced WebSocket connection with recovery capabilities
 */
export class RecoverableWebSocket {
  private connectionManager: ConnectionManager;
  private userId: string;
  private roomId: string;

  constructor(userId: string, roomId: string, wsUrl?: string) {
    this.userId = userId;
    this.roomId = roomId;
    this.connectionManager = createRoomConnectionManager(userId, roomId, wsUrl);

    this.setupConnectionHandlers();
  }

  /**
   * Setup connection event handlers
   */
  private setupConnectionHandlers(): void {
    this.connectionManager.onConnected(() => {
      console.log(`🎉 User ${this.userId} reconnected to room ${this.roomId}`);

      // Send reconnection message to server
      this.connectionManager.send({
        type: "reconnected",
        userId: this.userId,
        roomId: this.roomId,
        payload: {
          message: "User reconnected to room",
        },
      });
    });

    this.connectionManager.onError((error) => {
      console.error(`🚨 Connection error for user ${this.userId}:`, error);
    });
  }

  /**
   * Send message through connection manager
   */
  send(message: any): boolean {
    return this.connectionManager.send(message);
  }

  /**
   * Connect to WebSocket
   */
  async connect(): Promise<void> {
    return this.connectionManager.connect();
  }

  /**
   * Disconnect gracefully
   */
  disconnect(): void {
    this.connectionManager.disconnect();
  }

  /**
   * Get connection state
   */
  getState(): any {
    return this.connectionManager.getState();
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connectionManager.isConnected();
  }
}
