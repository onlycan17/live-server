import * as mediasoup from "mediasoup";
import { WebSocket } from "ws";
import { MediasoupService } from "./MediasoupService";

export interface WebRtcPeer {
  transport: mediasoup.types.WebRtcTransport;
  producer?: mediasoup.types.Producer;
  consumer?: mediasoup.types.Consumer;
  userId: string;
  roomId: string;
  role: "broadcaster" | "viewer";
  selectedProducers?: string[];
}

export class WebRtcHandler {
  private mediasoupService: MediasoupService;
  private rooms: Map<string, Map<string, WebRtcPeer>> = new Map();
  private peerConnections: Map<WebSocket, WebRtcPeer> = new Map();

  constructor(mediasoupService: MediasoupService) {
    this.mediasoupService = mediasoupService;
  }

  /**
   * 웹소켓 연결에 대한 WebRTC 피어를 생성합니다.
   */
  async createPeer(
    ws: WebSocket,
    roomId: string,
    userId: string,
    role: "broadcaster" | "viewer",
  ): Promise<WebRtcPeer | null> {
    try {
      let roomConfig = this.mediasoupService.getRoomConfig(roomId);

      // 방이 없으면 생성
      if (!roomConfig) {
        roomConfig = await this.mediasoupService.createRoom(roomId);
      }

      // WebRTC Transport 생성
      const transport = await roomConfig.router.createWebRtcTransport({
        listenInfos: [
          {
            protocol: "udp",
            ip: "0.0.0.0",
            announcedIp: process.env.ANNOUNCED_IP || undefined,
            port: 0, // 자동 포트 할당
          },
        ],
        enableUdp: true,
        enableTcp: true,
        preferUdp: true,
      });

      // 피어 정보 저장
      const peer: WebRtcPeer = {
        transport,
        userId,
        roomId,
        role,
      };

      // 방별 피어 맵에 저장
      if (!this.rooms.has(roomId)) {
        this.rooms.set(roomId, new Map());
      }
      this.rooms.get(roomId)!.set(userId, peer);

      // 웹소켓별 피어 연결 저장
      this.peerConnections.set(ws, peer);

      // Transport 이벤트 핸들러 설정
      transport.on("@close", () => {
        console.log(`🔌 Transport closed for user: ${userId}`);
      });

      transport.on("dtlsstatechange", (dtlsState) => {
        console.log(`🔐 DTLS state changed for user ${userId}: ${dtlsState}`);
      });

      return {
        ...peer,
        transport,
      };
    } catch (error) {
      console.error(`❌ Failed to create peer for user ${userId}:`, error);
      return null;
    }
  }

  /**
   * 방송자용 미디어 프로듀서를 생성합니다.
   */
  async createProducer(
    peer: WebRtcPeer,
    track: MediaStreamTrack,
    rtpParameters: any,
  ): Promise<mediasoup.types.Producer | null> {
    try {
      const roomConfig = this.mediasoupService.getRoomConfig(peer.roomId);
      if (!roomConfig) {
        console.error(`❌ Room config not found: ${peer.roomId}`);
        return null;
      }

      const producer = await peer.transport.produce({
        kind: track.kind as "audio" | "video",
        rtpParameters,
        appData: {
          userId: peer.userId,
          roomId: peer.roomId,
        },
      });

      // Producer 이벤트 핸들러 설정
      producer.on("transportclose", () => {
        console.log(`🔇 Producer closed for user: ${peer.userId}`);
        peer.producer = undefined;
      });

      producer.on("score", (score: any) => {
        console.log(`📊 Producer score for user ${peer.userId}:`, score);
      });

      peer.producer = producer;

      // 룸의 프로듀서 맵에 저장
      roomConfig.producers.set(producer.id, producer);

      console.log(`🎤 Producer created for user: ${peer.userId}, kind: ${track.kind}`);
      return producer;
    } catch (error) {
      console.error(`❌ Failed to create producer for user ${peer.userId}:`, error);
      return null;
    }
  }

  /**
   * 시청자용 미디어 컨슈머를 생성합니다.
   */
  async createConsumer(
    peer: WebRtcPeer,
    producerId: string,
    rtpCapabilities: any,
  ): Promise<mediasoup.types.Consumer | null> {
    try {
      const roomConfig = this.mediasoupService.getRoomConfig(peer.roomId);
      if (!roomConfig) {
        console.error(`❌ Room config not found: ${peer.roomId}`);
        return null;
      }

      const producer = roomConfig.producers.get(producerId);
      if (!producer) {
        console.error(`❌ Producer not found: ${producerId}`);
        return null;
      }

      // 컨슈머 생성
      const consumer = await peer.transport.consume({
        producerId,
        rtpCapabilities,
        appData: {
          userId: peer.userId,
          roomId: peer.roomId,
        },
      });

      // Consumer 이벤트 핸들러 설정
      consumer.on("producerclose", () => {
        console.log(`🔇 Consumer closed for user: ${peer.userId}`);
        peer.consumer = undefined;
      });

      consumer.on("producerpause", () => {
        console.log(`⏸️ Consumer paused for user: ${peer.userId}`);
      });

      consumer.on("producerresume", () => {
        console.log(`▶️ Consumer resumed for user: ${peer.userId}`);
      });

      consumer.on("score", (score: any) => {
        console.log(`📊 Consumer score for user ${peer.userId}:`, score);
      });

      consumer.on("layerschange", (layers) => {
        console.log(`🎬 Layers changed for user ${peer.userId}:`, layers);
      });

      peer.consumer = consumer;

      // 룸의 컨슈머 맵에 저장
      roomConfig.consumers.set(consumer.id, consumer);

      console.log(`👂 Consumer created for user: ${peer.userId}, producer: ${producerId}`);
      return consumer;
    } catch (error) {
      console.error(`❌ Failed to create consumer for user ${peer.userId}:`, error);
      return null;
    }
  }

  /**
   * 피어의 연결을 종료합니다.
   */
  async closePeer(ws: WebSocket, userId: string, roomId: string): Promise<void> {
    const peer = this.peerConnections.get(ws);
    if (!peer) return;

    try {
      // Producer 종료
      if (peer.producer) {
        await peer.producer.close();
        const roomConfig = this.mediasoupService.getRoomConfig(roomId);
        if (roomConfig) {
          roomConfig.producers.delete(peer.producer.id);
        }
      }

      // Consumer 종료
      if (peer.consumer) {
        await peer.consumer.close();
        const roomConfig = this.mediasoupService.getRoomConfig(roomId);
        if (roomConfig) {
          roomConfig.consumers.delete(peer.consumer.id);
        }
      }

      // Transport 종료
      await peer.transport.close();

      // 방별 피어 맵에서 제거
      const roomPeers = this.rooms.get(roomId);
      if (roomPeers) {
        roomPeers.delete(userId);
        if (roomPeers.size === 0) {
          this.rooms.delete(roomId);
        }
      }

      // 웹소켓별 피어 연결 제거
      this.peerConnections.delete(ws);

      console.log(`🔌 Peer closed for user: ${userId}`);
    } catch (error) {
      console.error(`❌ Failed to close peer for user ${userId}:`, error);
    }
  }

  /**
   * 웹소켓 연결이 종료될 때 모든 피어를 정리합니다.
   */
  async cleanupPeer(ws: WebSocket): Promise<void> {
    const peer = this.peerConnections.get(ws);
    if (!peer) return;

    await this.closePeer(ws, peer.userId, peer.roomId);
  }

  /**
   * 특정 방의 모든 피어를 가져옵니다.
   */
  getRoomPeers(roomId: string): Map<string, WebRtcPeer> | undefined {
    return this.rooms.get(roomId);
  }

  /**
   * 특정 피어를 가져옵니다.
   */
  getPeer(ws: WebSocket): WebRtcPeer | undefined {
    return this.peerConnections.get(ws);
  }

  /**
   * 피어의 트랜스포트 정보를 가져옵니다.
   */
  async getTransportInfo(peer: WebRtcPeer): Promise<any> {
    try {
      return await peer.transport.dump();
    } catch (error) {
      console.error(`❌ Failed to get transport info for user ${peer.userId}:`, error);
      return null;
    }
  }

  /**
   * 특정 방의 모든 프로듀서 정보를 가져옵니다.
   */
  getRoomProducers(roomId: string): Map<string, mediasoup.types.Producer> | undefined {
    const roomConfig = this.mediasoupService.getRoomConfig(roomId);
    return roomConfig?.producers;
  }

  /**
   * 시스템 상태를 가져옵니다.
   */
  getStatus() {
    return {
      rooms: this.rooms.size,
      totalPeers: Array.from(this.rooms.values()).reduce((sum, peers) => sum + peers.size, 0),
      totalProducers: Array.from(this.rooms.values()).reduce(
        (sum, peers) => sum + Array.from(peers.values()).filter((p) => p.producer).length,
        0,
      ),
      totalConsumers: Array.from(this.rooms.values()).reduce(
        (sum, peers) => sum + Array.from(peers.values()).filter((p) => p.consumer).length,
        0,
      ),
      totalTransports: Array.from(this.rooms.values()).reduce((sum, peers) => sum + peers.size, 0),
    };
  }
}
