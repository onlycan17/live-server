import { promises as fs } from "fs";
import path from "path";

export interface RecordingConfig {
  outputDir: string;
  format: "mp4" | "mkv";
  videoBitrate?: string;
  audioBitrate?: string;
  resolution?: string;
  framerate?: number;
}

export interface RecordingSession {
  id: string;
  roomId: string;
  filePath: string;
  config: RecordingConfig;
  startTime: Date;
  endTime?: Date;
  status: "recording" | "stopped" | "error";
  fileSize: number;
}

export class RecordingService {
  private activeRecordings: Map<string, RecordingSession> = new Map();
  private config: RecordingConfig;

  constructor(config: Partial<RecordingConfig> = {}) {
    this.config = {
      outputDir: "./recordings",
      format: "mp4",
      videoBitrate: "2500k",
      audioBitrate: "128k",
      resolution: "1280x720",
      framerate: 30,
      ...config,
    };

    // 출력 디렉토리 생성
    this.ensureOutputDirectory();
  }

  /**
   * 출력 디렉토리를 생성합니다.
   */
  private async ensureOutputDirectory(): Promise<void> {
    try {
      await fs.mkdir(this.config.outputDir, { recursive: true });
      console.log(`📁 Recording directory ensured: ${this.config.outputDir}`);
    } catch (error) {
      console.error(`❌ Failed to create recording directory:`, error);
      throw error;
    }
  }

  /**
   * 방에 대한 녹화를 시작합니다.
   */
  async startRecording(
    roomId: string,
    configOverride?: Partial<RecordingConfig>,
  ): Promise<RecordingSession | null> {
    try {
      // 이미 녹화 중인지 확인
      if (this.activeRecordings.has(roomId)) {
        console.warn(`⚠️ Recording already in progress for room: ${roomId}`);
        return null;
      }

      // 세션 설정
      const sessionConfig = { ...this.config, ...configOverride };
      const fileName = `${roomId}_${new Date().toISOString().replace(/[:.]/g, "-")}.${sessionConfig.format}`;
      const filePath = path.join(sessionConfig.outputDir, fileName);

      const session: RecordingSession = {
        id: `rec_${Date.now()}`,
        roomId,
        filePath,
        config: sessionConfig,
        startTime: new Date(),
        status: "recording",
        fileSize: 0,
      };

      // 녹화 시작 로그 (실제 구현에서는 FFmpeg 프로세스를 실행)
      console.log(`🎬 Recording started for room ${roomId}: ${filePath}`);

      this.activeRecordings.set(roomId, session);

      // 파일 크기 모니터링 시작
      this.monitorFileSize(session);

      return session;
    } catch (error) {
      console.error(`❌ Failed to start recording for room ${roomId}:`, error);
      return null;
    }
  }

  /**
   * 파일 크기 모니터링
   */
  private async monitorFileSize(session: RecordingSession): Promise<void> {
    const interval = setInterval(async () => {
      if (session.status !== "recording") {
        clearInterval(interval);
        return;
      }

      try {
        const stats = await fs.stat(session.filePath);
        session.fileSize = stats.size;
      } catch (error) {
        // 파일이 아직 생성되지 않은 경우 무시
      }
    }, 1000);
  }

  /**
   * 방에 대한 녹화를 중지합니다.
   */
  async stopRecording(roomId: string): Promise<boolean> {
    try {
      const session = this.activeRecordings.get(roomId);
      if (!session) {
        console.warn(`⚠️ No active recording found for room: ${roomId}`);
        return false;
      }

      // 녹화 종료
      session.endTime = new Date();
      session.status = "stopped";

      // 파일 크기 최종 확인
      try {
        const stats = await fs.stat(session.filePath);
        session.fileSize = stats.size;
        console.log(`📊 Recording file size: ${(session.fileSize / 1024 / 1024).toFixed(2)} MB`);
      } catch (error) {
        console.error(`❌ Failed to get final file size:`, error);
      }

      console.log(`⏹️ Recording stopped for room: ${roomId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to stop recording for room ${roomId}:`, error);
      return false;
    }
  }

  /**
   * 방의 녹화 상태를 가져옵니다.
   */
  getRecordingStatus(roomId: string): RecordingSession | null {
    return this.activeRecordings.get(roomId) || null;
  }

  /**
   * 모든 활성 녹화 세션을 가져옵니다.
   */
  getAllActiveRecordings(): RecordingSession[] {
    return Array.from(this.activeRecordings.values());
  }

  /**
   * 특정 방의 녹화를 가져옵니다.
   */
  getRoomRecordings(roomId: string): RecordingSession[] {
    return Array.from(this.activeRecordings.values()).filter(
      (session) => session.roomId === roomId,
    );
  }

  /**
   * 녹화 설정을 업데이트합니다.
   */
  updateConfig(newConfig: Partial<RecordingConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log(`📝 Recording config updated:`, this.config);
  }

  /**
   * 녹화 설정을 가져옵니다.
   */
  getConfig(): RecordingConfig {
    return { ...this.config };
  }

  /**
   * 녹화된 파일 목록을 가져옵니다.
   */
  async getRecordedList(outputDir?: string): Promise<
    Array<{
      fileName: string;
      filePath: string;
      fileSize: number;
      createdAt: Date;
    }>
  > {
    try {
      const targetDir = outputDir || this.config.outputDir;
      const files = await fs.readdir(targetDir);

      const recordings = await Promise.all(
        files
          .filter((file) => file.match(/\.(mp4|mkv|avi|mov)$/i))
          .map(async (fileName) => {
            const filePath = path.join(targetDir, fileName);
            const stats = await fs.stat(filePath);

            return {
              fileName,
              filePath,
              fileSize: stats.size,
              createdAt: stats.birthtime,
            };
          }),
      );

      return recordings.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    } catch (error) {
      console.error(`❌ Failed to get recording list:`, error);
      return [];
    }
  }

  /**
   * 녹화 파일을 삭제합니다.
   */
  async deleteRecording(filePath: string): Promise<boolean> {
    try {
      await fs.unlink(filePath);
      console.log(`🗑️ Recording deleted: ${filePath}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to delete recording ${filePath}:`, error);
      return false;
    }
  }

  /**
   * 시스템 상태를 가져옵니다.
   */
  getStatus() {
    return {
      activeRecordings: this.activeRecordings.size,
      config: this.config,
      outputDir: this.config.outputDir,
      format: this.config.format,
    };
  }

  /**
   * 모든 녹화를 정리합니다.
   */
  async cleanup(): Promise<void> {
    try {
      // 모든 활성 녹화 중지
      for (const [roomId] of this.activeRecordings) {
        await this.stopRecording(roomId);
      }

      console.log("🧹 Recording service cleaned up");
    } catch (error) {
      console.error("❌ Failed to cleanup recording service:", error);
    }
  }
}
