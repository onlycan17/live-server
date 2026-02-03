export interface WebRtcViewer {
  roomId: string;
  userId: string;
  peerConnection: RTCPeerConnection;
  remoteStream: MediaStream | null;
  consumers: Map<string, any>; // mediasoup consumer references
  iceCandidates: RTCIceCandidate[];
  isConnected: boolean;
}

export class ViewerService {
  private viewers: Map<string, WebRtcViewer> = new Map();

  /**
   * 새로운 시청자를 생성합니다.
   */
  createViewer(roomId: string, userId: string): WebRtcViewer {
    const peerConnection = new RTCPeerConnection({
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302",
        },
        {
          urls: "stun:stun1.l.google.com:19302",
        },
      ],
    });

    const viewer: WebRtcViewer = {
      roomId,
      userId,
      peerConnection,
      remoteStream: null,
      consumers: new Map(),
      iceCandidates: [],
      isConnected: false,
    };

    // ICE candidate 수집
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        viewer.iceCandidates.push(event.candidate);
        console.log(`🧊 ICE candidate collected for viewer ${userId}:`, event.candidate);
      }
    };

    // ICE 연결 상태 변경
    peerConnection.oniceconnectionstatechange = () => {
      console.log(
        `🧊 ICE connection state changed for viewer ${userId}:`,
        peerConnection.iceConnectionState,
      );
    };

    // 연결 상태 변경
    peerConnection.onconnectionstatechange = () => {
      console.log(
        `🔗 Connection state changed for viewer ${userId}:`,
        peerConnection.connectionState,
      );
    };

    // 원격 트랙 수신 이벤트
    peerConnection.ontrack = (event) => {
      console.log(`📺 Track received for viewer ${userId}:`, event.track.kind);

      if (!viewer.remoteStream) {
        viewer.remoteStream = new MediaStream();
      }

      viewer.remoteStream.addTrack(event.track);
    };

    // 실패 처리
    peerConnection.onconnectionstatechange = () => {
      if (peerConnection.connectionState === "failed") {
        console.error(`❌ WebRTC connection failed for viewer ${userId}`);
      }
    };

    this.viewers.set(userId, viewer);
    return viewer;
  }

  /**
   * 시청자를 가져옵니다.
   */
  getViewer(userId: string): WebRtcViewer | undefined {
    return this.viewers.get(userId);
  }

  /**
   * 방에 있는 모든 시청자를 가져옵니다.
   */
  getViewersByRoom(roomId: string): WebRtcViewer[] {
    return Array.from(this.viewers.values()).filter((v) => v.roomId === roomId);
  }

  /**
   * WebRTC answer를 생성합니다.
   */
  async createAnswer(viewer: WebRtcViewer): Promise<RTCSessionDescriptionInit | null> {
    try {
      const answer = await viewer.peerConnection.createAnswer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });

      await viewer.peerConnection.setLocalDescription(answer);

      console.log(`📥 Answer created for viewer ${viewer.userId}`);
      return answer;
    } catch (error) {
      console.error(`❌ Failed to create answer for viewer ${viewer.userId}:`, error);
      return null;
    }
  }

  /**
   * WebRTC offer를 처리합니다.
   */
  async handleOffer(viewer: WebRtcViewer, offer: RTCSessionDescriptionInit): Promise<boolean> {
    try {
      await viewer.peerConnection.setRemoteDescription(offer);

      console.log(`📤 Offer handled for viewer ${viewer.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to handle offer for viewer ${viewer.userId}:`, error);
      return false;
    }
  }

  /**
   * ICE candidate를 처리합니다.
   */
  async addIceCandidate(viewer: WebRtcViewer, candidate: RTCIceCandidateInit): Promise<boolean> {
    try {
      await viewer.peerConnection.addIceCandidate(candidate);

      console.log(`🧊 ICE candidate added for viewer ${viewer.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to add ICE candidate for viewer ${viewer.userId}:`, error);
      return false;
    }
  }

  /**
   * 연결을 설정합니다.
   */
  async setupConnection(viewer: WebRtcViewer): Promise<boolean> {
    try {
      viewer.isConnected = true;

      // Pending ICE candidates 처리
      if (viewer.iceCandidates.length > 0) {
        for (const candidate of viewer.iceCandidates) {
          await viewer.peerConnection.addIceCandidate(candidate);
        }
        viewer.iceCandidates = [];
      }

      console.log(`🔗 Connection setup completed for viewer ${viewer.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to setup connection for viewer ${viewer.userId}:`, error);
      return false;
    }
  }

  /**
   * 연결을 해제합니다.
   */
  async disconnect(viewer: WebRtcViewer): Promise<boolean> {
    try {
      viewer.isConnected = false;

      // 원격 스트림 정리
      if (viewer.remoteStream) {
        viewer.remoteStream.getTracks().forEach((track) => {
          track.stop();
        });
        viewer.remoteStream = null;
      }

      // 연결 닫기
      viewer.peerConnection.close();

      console.log(`🔌 Connection disconnected for viewer ${viewer.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to disconnect for viewer ${viewer.userId}:`, error);
      return false;
    }
  }

  /**
   * 시청자를 제거합니다.
   */
  removeViewer(userId: string): void {
    const viewer = this.viewers.get(userId);
    if (viewer) {
      if (viewer.isConnected) {
        this.disconnect(viewer);
      }
      this.viewers.delete(userId);
      console.log(`👥 Viewer removed: ${userId}`);
    }
  }

  /**
   * 모든 시청자를 가져옵니다.
   */
  getAllViewers(): WebRtcViewer[] {
    return Array.from(this.viewers.values());
  }

  /**
   * 특정 방의 모든 시청자를 가져옵니다.
   */
  getRoomViewers(roomId: string): WebRtcViewer[] {
    return Array.from(this.viewers.values()).filter((v) => v.roomId === roomId);
  }

  /**
   * 시청자의 원격 비디오 엘리먼트를 설정합니다.
   */
  setupRemoteVideo(viewer: WebRtcViewer, videoElement: HTMLVideoElement): void {
    if (viewer.remoteStream) {
      videoElement.srcObject = viewer.remoteStream;
    }
  }

  /**
   * 시청자의 원격 비디오 엘리먼트를 해제합니다.
   */
  clearRemoteVideo(viewer: WebRtcViewer, videoElement: HTMLVideoElement): void {
    videoElement.srcObject = null;
  }

  /**
   * 특정 트랙의 활성화 상태를 설정합니다.
   */
  setTrackEnabled(viewer: WebRtcViewer, kind: "audio" | "video", enabled: boolean): boolean {
    try {
      if (!viewer.remoteStream) {
        return false;
      }

      const tracks = viewer.remoteStream.getTracks().filter((track) => track.kind === kind);
      if (tracks.length === 0) {
        return false;
      }

      tracks.forEach((track) => {
        track.enabled = enabled;
      });

      console.log(
        `🎛️ ${kind} track ${enabled ? "enabled" : "disabled"} for viewer ${viewer.userId}`,
      );
      return true;
    } catch (error) {
      console.error(`❌ Failed to set track enabled for viewer ${viewer.userId}:`, error);
      return false;
    }
  }

  /**
   * 시청자의 연결 상태를 가져옵니다.
   */
  getConnectionState(viewer: WebRtcViewer): RTCPeerConnectionState {
    return viewer.peerConnection.connectionState;
  }

  /**
   * 시청자의 ICE 연결 상태를 가져옵니다.
   */
  getIceConnectionState(viewer: WebRtcViewer): RTCIceConnectionState {
    return viewer.peerConnection.iceConnectionState;
  }

  /**
   * 시청자의 통계 정보를 가져옵니다.
   */
  async getStats(viewer: WebRtcViewer): Promise<RTCStatsReport | null> {
    try {
      return await viewer.peerConnection.getStats();
    } catch (error) {
      console.error(`❌ Failed to get stats for viewer ${viewer.userId}:`, error);
      return null;
    }
  }

  /**
   * 시스템 상태를 가져옵니다.
   */
  getStatus() {
    return {
      totalViewers: this.viewers.size,
      connectedViewers: Array.from(this.viewers.values()).filter((v) => v.isConnected).length,
      totalRooms: new Set(Array.from(this.viewers.values()).map((v) => v.roomId)).size,
      totalStreams: Array.from(this.viewers.values()).filter((v) => v.remoteStream).length,
    };
  }

  /**
   * 특정 방의 시청자 통계를 가져옵니다.
   */
  getRoomStats(roomId: string) {
    const roomViewers = this.getRoomViewers(roomId);
    return {
      totalViewers: roomViewers.length,
      connectedViewers: roomViewers.filter((v) => v.isConnected).length,
      totalStreams: roomViewers.filter((v) => v.remoteStream).length,
    };
  }
}
