import * as mediasoup from "mediasoup";

export interface MediasoupRoomConfig {
  router: mediasoup.types.Router;
  webrtcServer: mediasoup.types.WebRtcServer;
  producers: Map<string, mediasoup.types.Producer>;
  consumers: Map<string, mediasoup.types.Consumer>;
  transports: Map<string, mediasoup.types.Transport>;
}

export class MediasoupService {
  private workers: mediasoup.types.Worker[] = [];
  private routers: Map<string, mediasoup.types.Router> = new Map();
  private rooms: Map<string, MediasoupRoomConfig> = new Map();
  private workerCount: number;

  constructor(workerCount: number = 1) {
    this.workerCount = workerCount;
  }

  /**
   * mediasoup 워커를 초기화합니다.
   */
  async initialize(): Promise<void> {
    try {
      console.log(`🔄 Initializing ${this.workerCount} mediasoup workers...`);

      const rtcMinPort = resolvePortNumber(process.env.MEDIASOUP_RTC_MIN_PORT, 10000);
      const rtcMaxPort = resolvePortNumber(process.env.MEDIASOUP_RTC_MAX_PORT, 20000);

      if (rtcMinPort > rtcMaxPort) {
        throw new Error(
          `Invalid mediasoup RTC port range: ${rtcMinPort} > ${rtcMaxPort} (MEDIASOUP_RTC_MIN_PORT/MEDIASOUP_RTC_MAX_PORT)`,
        );
      }

      // 워커 생성
      for (let i = 0; i < this.workerCount; i++) {
        const worker = await mediasoup.createWorker({
          logLevel: "warn",
          logTags: ["info"],
          rtcMinPort,
          rtcMaxPort,
        });

        worker.on("died", () => {
          console.error(`❌ mediasoup worker died [pid:${worker.pid}]`);
          process.exit(1);
        });

        this.workers.push(worker);
        console.log(`✅ Worker ${i + 1} created [pid:${worker.pid}]`);
      }

      // 라우터 생성
      for (const worker of this.workers) {
        const router = await worker.createRouter({
          mediaCodecs: [
            {
              kind: "audio",
              mimeType: "audio/opus",
              clockRate: 48000,
              channels: 2,
            },
            {
              kind: "video",
              mimeType: "video/VP8",
              clockRate: 90000,
              parameters: {
                "x-google-start-bitrate": 1000,
              },
            },
          ],
        });

        const workerId = `worker_${worker.pid || 0}`;
        this.routers.set(workerId, router);
        console.log(`✅ Router created for worker`);
      }

      console.log("🎉 mediasoup initialization completed successfully");
    } catch (error) {
      console.error("❌ Failed to initialize mediasoup:", error);
      throw error;
    }
  }

  /**
   * 방에 대한 mediasoup 리소스를 생성합니다.
   */
  async createRoom(roomId: string): Promise<MediasoupRoomConfig> {
    const worker = this.workers[0];
    const workerId = `worker_${worker.pid || 0}`;

    const router =
      this.routers.get(workerId) ||
      (await worker.createRouter({
        mediaCodecs: [
          {
            kind: "audio",
            mimeType: "audio/opus",
            clockRate: 48000,
            channels: 2,
          },
          {
            kind: "video",
            mimeType: "video/VP8",
            clockRate: 90000,
            parameters: {
              "x-google-start-bitrate": 1000,
            },
          },
        ],
      }));

    const udpPort = resolveOptionalPortNumber(process.env.MEDIASOUP_WEBRTC_UDP_PORT);
    const tcpPort = resolveOptionalPortNumber(process.env.MEDIASOUP_WEBRTC_TCP_PORT);

    const webRtcServer = await worker.createWebRtcServer({
      listenInfos: [
        {
          protocol: "udp",
          ip: "0.0.0.0",
          announcedIp: process.env.ANNOUNCED_IP || undefined,
          port: udpPort ?? 0,
        },
        {
          protocol: "tcp",
          ip: "0.0.0.0",
          announcedIp: process.env.ANNOUNCED_IP || undefined,
          port: tcpPort ?? 0,
        },
      ],
    });

    const roomConfig: MediasoupRoomConfig = {
      router,
      webrtcServer: webRtcServer,
      producers: new Map(),
      consumers: new Map(),
      transports: new Map(),
    };

    this.rooms.set(roomId, roomConfig);
    this.routers.set(workerId, router);

    console.log(`🏠 Mediasoup room created: ${roomId}`);
    return roomConfig;
  }

  /**
   * 방의 mediasoup 리소스를 정리합니다.
   */
  async closeRoom(roomId: string): Promise<void> {
    const roomConfig = this.rooms.get(roomId);
    if (!roomConfig) return;

    // Producer 종료
    for (const [producerId, producer] of roomConfig.producers) {
      await producer.close();
      console.log(`🔇 Producer closed: ${producerId}`);
    }

    // Consumer 종료
    for (const [consumerId, consumer] of roomConfig.consumers) {
      await consumer.close();
      console.log(`🔇 Consumer closed: ${consumerId}`);
    }

    // Transport 종료
    for (const [transportId, transport] of roomConfig.transports) {
      await transport.close();
      console.log(`🔇 Transport closed: ${transportId}`);
    }

    // WebRTC 서버 종료
    await roomConfig.webrtcServer.close();
    console.log(`🔇 WebRTC server closed for room: ${roomId}`);

    this.rooms.delete(roomId);
    console.log(`🏠 Mediasoup room closed: ${roomId}`);
  }

  /**
   * 방의 mediasoup 설정을 가져옵니다.
   */
  getRoomConfig(roomId: string): MediasoupRoomConfig | undefined {
    return this.rooms.get(roomId);
  }

  /**
   * 라우터를 가져옵니다.
   */
  getRouter(): mediasoup.types.Router | undefined {
    return this.routers.values().next().value;
  }

  /**
   * 특정 방의 라우터를 가져옵니다.
   */
  getRoomRouter(roomId: string): mediasoup.types.Router | undefined {
    const roomConfig = this.rooms.get(roomId);
    return roomConfig?.router;
  }

  /**
   * WebRTC 서버를 가져옵니다.
   */
  getWebRtcServer(roomId: string): mediasoup.types.WebRtcServer | undefined {
    const roomConfig = this.rooms.get(roomId);
    return roomConfig?.webrtcServer;
  }

  /**
   * 모든 워커를 종료합니다.
   */
  async close(): Promise<void> {
    console.log("🔄 Shutting down mediasoup workers...");

    for (const room of this.rooms.values()) {
      await room.webrtcServer.close();
      for (const producer of room.producers.values()) {
        await producer.close();
      }
      for (const consumer of room.consumers.values()) {
        await consumer.close();
      }
      for (const transport of room.transports.values()) {
        await transport.close();
      }
    }

    this.rooms.clear();

    for (const worker of this.workers) {
      await worker.close();
    }

    this.workers = [];
    this.routers.clear();

    console.log("✅ mediasoup workers shut down successfully");
  }

  /**
   * 시스템 상태를 가져옵니다.
   */
  getStatus() {
    return {
      workers: this.workers.length,
      rooms: this.rooms.size,
      activeProducers: Array.from(this.rooms.values()).reduce(
        (sum, room) => sum + room.producers.size,
        0,
      ),
      activeConsumers: Array.from(this.rooms.values()).reduce(
        (sum, room) => sum + room.consumers.size,
        0,
      ),
      activeTransports: Array.from(this.rooms.values()).reduce(
        (sum, room) => sum + room.transports.size,
        0,
      ),
    };
  }
}

function resolvePortNumber(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid port value: ${value}`);
  }
  return parsed;
}

function resolveOptionalPortNumber(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }
  return resolvePortNumber(value, 0);
}
