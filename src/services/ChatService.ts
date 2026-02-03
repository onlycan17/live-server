import { ChatMessage, TypingIndicator } from "../types";

export class ChatService {
  private messages: Map<string, ChatMessage[]> = new Map();
  private typingIndicators: Map<string, TypingIndicator[]> = new Map();
  private maxHistory: number = 100;

  addMessage(roomId: string, message: Omit<ChatMessage, "id" | "timestamp">): ChatMessage {
    const chatMessage: ChatMessage = {
      ...message,
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
    };

    if (!this.messages.has(roomId)) {
      this.messages.set(roomId, []);
    }
    const roomMessages = this.messages.get(roomId)!;

    roomMessages.push(chatMessage);

    if (roomMessages.length > this.maxHistory) {
      roomMessages.shift();
    }

    console.log(`💬 Added chat message to room ${roomId}: ${chatMessage.content}`);
    return chatMessage;
  }

  getMessages(roomId: string): ChatMessage[] {
    return this.messages.get(roomId) || [];
  }

  deleteMessage(roomId: string, messageId: string): boolean {
    const roomMessages = this.messages.get(roomId);
    if (!roomMessages) {
      return false;
    }

    const index = roomMessages.findIndex((msg) => msg.id === messageId);
    if (index !== -1) {
      roomMessages.splice(index, 1);
      console.log(`🗑️ Deleted chat message ${messageId} from room ${roomId}`);
      return true;
    }
    return false;
  }

  clearMessages(roomId: string): void {
    this.messages.delete(roomId);
    console.log(`🧹 Cleared chat history for room ${roomId}`);
  }

  updateTypingIndicator(
    roomId: string,
    userId: string,
    userName: string,
    isTyping: boolean,
  ): TypingIndicator {
    const indicator: TypingIndicator = {
      userId,
      userName,
      roomId,
      isTyping,
      timestamp: new Date(),
    };

    if (!this.typingIndicators.has(roomId)) {
      this.typingIndicators.set(roomId, []);
    }
    const roomTyping = this.typingIndicators.get(roomId)!;

    const existingIndex = roomTyping.findIndex((t) => t.userId === userId);
    if (existingIndex !== -1) {
      roomTyping.splice(existingIndex, 1);
    }

    if (isTyping) {
      roomTyping.push(indicator);
    }

    const now = Date.now();
    this.typingIndicators.set(
      roomId,
      roomTyping.filter((t) => now - t.timestamp.getTime() < 5000),
    );

    console.log(`✏️ Updated typing indicator for ${userName} in room ${roomId}: ${isTyping}`);
    return indicator;
  }

  getTypingIndicators(roomId: string): TypingIndicator[] {
    return this.typingIndicators.get(roomId) || [];
  }

  getMessageCount(roomId: string): number {
    return this.messages.get(roomId)?.length || 0;
  }

  getStats() {
    const stats: {
      totalRooms: number;
      totalMessages: number;
      messagesPerRoom: { [roomId: string]: number };
    } = {
      totalRooms: 0,
      totalMessages: 0,
      messagesPerRoom: {},
    };

    this.messages.forEach((messages, roomId) => {
      stats.totalRooms++;
      stats.totalMessages += messages.length;
      stats.messagesPerRoom[roomId] = messages.length;
    });

    return stats;
  }

  cleanup(): void {
    this.messages.clear();
    this.typingIndicators.clear();
    console.log("🧹 Chat service cleaned up");
  }
}
