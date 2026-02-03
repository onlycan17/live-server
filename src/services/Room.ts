import { v4 as uuidv4 } from "uuid";
import { Room, User } from "../types";

export class RoomService {
  private rooms: Map<string, Room> = new Map();

  /**
   * 새로운 방을 생성합니다.
   */
  createRoom(name?: string): Room {
    const roomId = uuidv4();
    const room: Room = {
      id: roomId,
      name,
      broadcasters: new Map(),
      viewers: new Map(),
      createdAt: new Date(),
      isActive: false,
      recording: {
        enabled: false,
      },
    };

    this.rooms.set(roomId, room);
    return room;
  }

  /**
   * 방 ID로 방을 조회합니다.
   */
  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  /**
   * 활성화된 방 목록을 조회합니다.
   */
  getActiveRooms(): Room[] {
    return Array.from(this.rooms.values()).filter((room) => room.isActive);
  }

  /**
   * 방에 사용자를 참여시킵니다.
   */
  joinRoom(roomId: string, user: User): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }

    // 방송자는 여러 명 가능
    if (user.role === "broadcaster" && room.broadcasters.has(user.id)) {
      return false;
    }

    // 사용자 추가
    if (user.role === "broadcaster") {
      room.broadcasters.set(user.id, user);
    } else {
      room.viewers.set(user.id, user);
    }

    // 첫 번째 방송자가 들어오면 방을 활성화
    if (user.role === "broadcaster" && !room.isActive && room.broadcasters.size === 1) {
      room.isActive = true;
    }

    return true;
  }

  /**
   * 방에서 사용자를 퇴장시킵니다.
   */
  leaveRoom(roomId: string, userId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }

    // 방송자 퇴장
    if (room.broadcasters.has(userId)) {
      room.broadcasters.delete(userId);

      // 방송자가 모두 떠나면 방 비활성화
      if (room.broadcasters.size === 0) {
        room.isActive = false;
        // 모든 시청자도 퇴장 처리
        room.viewers.clear();
      }
    } else {
      // 시청자 퇴장
      room.viewers.delete(userId);
    }

    return true;
  }

  /**
   * 방을 닫습니다.
   */
  closeRoom(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }

    // 모든 사용자 퇴장 처리
    room.broadcasters.clear();
    room.viewers.clear();

    // 방 비활성화
    room.isActive = false;

    return true;
  }

  /**
   * 방의 현재 상태 정보를 가져옵니다.
   */
  getRoomInfo(roomId: string): {
    id: string;
    name?: string;
    broadcasters: User[];
    viewerCount: number;
    isActive: boolean;
    createdAt: Date;
  } | null {
    const room = this.rooms.get(roomId);
    if (!room) {
      return null;
    }

    return {
      id: room.id,
      name: room.name,
      broadcasters: Array.from(room.broadcasters.values()),
      viewerCount: room.viewers.size,
      isActive: room.isActive,
      createdAt: room.createdAt,
    };
  }

  /**
   * 특정 방의 모든 사용자 목록을 가져옵니다.
   */
  getRoomUsers(roomId: string): User[] {
    const room = this.rooms.get(roomId);
    if (!room) {
      return [];
    }

    const users: User[] = [];

    room.broadcasters.forEach((user) => {
      users.push(user);
    });

    room.viewers.forEach((user) => {
      users.push(user);
    });

    return users;
  }

  /**
   * 방의 녹화 상태를 설정합니다.
   */
  setRecording(roomId: string, enabled: boolean): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }

    // recording 객체가 없으면 생성
    if (!room.recording) {
      room.recording = { enabled: false };
    }

    room.recording.enabled = enabled;

    if (enabled && !room.recording.startedAt) {
      room.recording.startedAt = new Date();
    } else if (!enabled && room.recording.startedAt) {
      // 녹화 종료 시 파일 경로 설정 (실제 구현에서는 FFmpeg가 처리)
      room.recording.filePath = `./recordings/${roomId}_${Date.now()}.mp4`;
    }

    return true;
  }
}
