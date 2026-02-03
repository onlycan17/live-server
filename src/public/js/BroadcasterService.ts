export interface WebRtcBroadcaster {
  roomId: string;
  userId: string;
  peerConnection: RTCPeerConnection;
  localStream: MediaStream | null;
  producers: Map<string, any>; // mediasoup producer references
  iceCandidates: RTCIceCandidate[];
  isStreaming: boolean;
}

export class BroadcasterService {
  private broadcasters: Map<string, WebRtcBroadcaster> = new Map();

  /**
   * 새로운 방송자를 생성합니다.
   */
  createBroadcaster(roomId: string, userId: string): WebRtcBroadcaster {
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

    const broadcaster: WebRtcBroadcaster = {
      roomId,
      userId,
      peerConnection,
      localStream: null,
      producers: new Map(),
      iceCandidates: [],
      isStreaming: false,
    };

    // ICE candidate 수집
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        broadcaster.iceCandidates.push(event.candidate);
        console.log(`🧊 ICE candidate collected for broadcaster ${userId}:`, event.candidate);
      }
    };

    // ICE 연결 상태 변경
    peerConnection.oniceconnectionstatechange = () => {
      console.log(
        `🧊 ICE connection state changed for broadcaster ${userId}:`,
        peerConnection.iceConnectionState,
      );
    };

    // 연결 상태 변경
    peerConnection.onconnectionstatechange = () => {
      console.log(
        `🔗 Connection state changed for broadcaster ${userId}:`,
        peerConnection.connectionState,
      );
    };

    // 트랙 추가 이벤트
    peerConnection.ontrack = (event) => {
      console.log(`🎵 Track received for broadcaster ${userId}:`, event.track.kind);
    };

    // 실패 처리
    peerConnection.onconnectionstatechange = () => {
      if (peerConnection.connectionState === "failed") {
        console.error(`❌ WebRTC connection failed for broadcaster ${userId}`);
      }
    };

    this.broadcasters.set(userId, broadcaster);
    return broadcaster;
  }

  /**
   * 방송자를 가져옵니다.
   */
  getBroadcaster(userId: string): WebRtcBroadcaster | undefined {
    return this.broadcasters.get(userId);
  }

  /**
   * 카메라 스트림을 설정합니다.
   */
  async setupCameraStream(
    broadcaster: WebRtcBroadcaster,
    deviceId?: string,
  ): Promise<MediaStream | null> {
    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId ? { deviceId: { exact: deviceId } } : true,
        audio: true,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      broadcaster.localStream = stream;

      // 트랙을 PeerConnection에 추가
      stream.getTracks().forEach((track) => {
        broadcaster.peerConnection.addTrack(track, stream);
      });

      console.log(`📹 Camera stream setup completed for broadcaster ${broadcaster.userId}`);
      return stream;
    } catch (error) {
      console.error(
        `❌ Failed to setup camera stream for broadcaster ${broadcaster.userId}:`,
        error,
      );
      return null;
    }
  }

  /**
   * 가짜 카메라 스트림을 설정합니다. (테스트용)
   */
  async setupFakeCameraStream(broadcaster: WebRtcBroadcaster): Promise<MediaStream | null> {
    try {
      // Canvas를 사용한 가짜 비디오 스트림 생성
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("Failed to get canvas context");
      }

      // 가짜 비디오 트랙 생성
      const videoTrack = canvas.captureStream(30).getVideoTracks()[0];

      // 가짜 오디오 트랙 생성
      const audioContext = new AudioContext();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      oscillator.frequency.value = 440; // A4 음
      gainNode.gain.value = 0.1; // 낮은 볼륨

      const audioTrack = audioContext.createMediaStreamDestination().stream.getAudioTracks()[0];

      const stream = new MediaStream([videoTrack, audioTrack]);
      broadcaster.localStream = stream;

      // 트랙을 PeerConnection에 추가
      stream.getTracks().forEach((track) => {
        broadcaster.peerConnection.addTrack(track, stream);
      });

      // 애니메이션 루프 시작
      let hue = 0;
      const animate = () => {
        if (!broadcaster.isStreaming) return;

        ctx.fillStyle = `hsl(${hue}, 70%, 50%)`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 패턴 그리기
        ctx.strokeStyle = "white";
        ctx.lineWidth = 2;
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const radius = 100 + Math.sin(Date.now() * 0.001) * 50;

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();

        hue = (hue + 1) % 360;
        requestAnimationFrame(animate);
      };

      animate();

      console.log(`🎭 Fake camera stream setup completed for broadcaster ${broadcaster.userId}`);
      return stream;
    } catch (error) {
      console.error(
        `❌ Failed to setup fake camera stream for broadcaster ${broadcaster.userId}:`,
        error,
      );
      return null;
    }
  }

  /**
   * WebRTC offer를 생성합니다.
   */
  async createOffer(broadcaster: WebRtcBroadcaster): Promise<RTCSessionDescriptionInit | null> {
    try {
      const offer = await broadcaster.peerConnection.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });

      await broadcaster.peerConnection.setLocalDescription(offer);

      console.log(`📤 Offer created for broadcaster ${broadcaster.userId}`);
      return offer;
    } catch (error) {
      console.error(`❌ Failed to create offer for broadcaster ${broadcaster.userId}:`, error);
      return null;
    }
  }

  /**
   * WebRTC answer를 처리합니다.
   */
  async handleAnswer(
    broadcaster: WebRtcBroadcaster,
    answer: RTCSessionDescriptionInit,
  ): Promise<boolean> {
    try {
      await broadcaster.peerConnection.setRemoteDescription(answer);

      console.log(`📥 Answer handled for broadcaster ${broadcaster.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to handle answer for broadcaster ${broadcaster.userId}:`, error);
      return false;
    }
  }

  /**
   * ICE candidate를 처리합니다.
   */
  async addIceCandidate(
    broadcaster: WebRtcBroadcaster,
    candidate: RTCIceCandidateInit,
  ): Promise<boolean> {
    try {
      await broadcaster.peerConnection.addIceCandidate(candidate);

      console.log(`🧊 ICE candidate added for broadcaster ${broadcaster.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to add ICE candidate for broadcaster ${broadcaster.userId}:`, error);
      return false;
    }
  }

  /**
   * 스트리밍을 시작합니다.
   */
  async startStreaming(broadcaster: WebRtcBroadcaster): Promise<boolean> {
    try {
      broadcaster.isStreaming = true;

      // Pending ICE candidates 처리
      if (broadcaster.iceCandidates.length > 0) {
        for (const candidate of broadcaster.iceCandidates) {
          await broadcaster.peerConnection.addIceCandidate(candidate);
        }
        broadcaster.iceCandidates = [];
      }

      console.log(`🚀 Streaming started for broadcaster ${broadcaster.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to start streaming for broadcaster ${broadcaster.userId}:`, error);
      return false;
    }
  }

  /**
   * 스트리밍을 중지합니다.
   */
  async stopStreaming(broadcaster: WebRtcBroadcaster): Promise<boolean> {
    try {
      broadcaster.isStreaming = false;

      // 모든 트랙 중지
      if (broadcaster.localStream) {
        broadcaster.localStream.getTracks().forEach((track) => {
          track.stop();
        });
      }

      // 연결 닫기
      broadcaster.peerConnection.close();

      console.log(`⏹️ Streaming stopped for broadcaster ${broadcaster.userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to stop streaming for broadcaster ${broadcaster.userId}:`, error);
      return false;
    }
  }

  /**
   * 방송자를 제거합니다.
   */
  removeBroadcaster(userId: string): void {
    const broadcaster = this.broadcasters.get(userId);
    if (broadcaster) {
      if (broadcaster.isStreaming) {
        this.stopStreaming(broadcaster);
      }
      this.broadcasters.delete(userId);
      console.log(`👤 Broadcaster removed: ${userId}`);
    }
  }

  /**
   * 모든 방송자를 가져옵니다.
   */
  getAllBroadcasters(): WebRtcBroadcaster[] {
    return Array.from(this.broadcasters.values());
  }

  /**
   * 특정 방의 모든 방송자를 가져옵니다.
   */
  getBroadcastersByRoom(roomId: string): WebRtcBroadcaster[] {
    return Array.from(this.broadcasters.values()).filter((b) => b.roomId === roomId);
  }

  /**
   * 시스템 상태를 가져옵니다.
   */
  getStatus() {
    return {
      totalBroadcasters: this.broadcasters.size,
      streamingBroadcasters: Array.from(this.broadcasters.values()).filter((b) => b.isStreaming)
        .length,
      totalRooms: new Set(Array.from(this.broadcasters.values()).map((b) => b.roomId)).size,
    };
  }
}
