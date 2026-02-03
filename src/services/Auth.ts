import jwt from "jsonwebtoken";
import { User } from "../types";

export interface TokenPayload {
  userId: string;
  userName?: string;
  role: "broadcaster" | "viewer";
  iat?: number;
  exp?: number;
}

export class AuthService {
  private jwtSecret: string;

  constructor(jwtSecret: string) {
    this.jwtSecret = jwtSecret;
  }

  /**
   * JWT 토큰을 생성합니다.
   */
  generateToken(user: User): string {
    const payload: TokenPayload = {
      userId: user.id,
      userName: user.name,
      role: user.role,
    };

    return jwt.sign(payload, this.jwtSecret, { expiresIn: "24h" });
  }

  /**
   * JWT 토큰을 검증합니다.
   */
  verifyToken(token: string): TokenPayload | null {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as TokenPayload;
      return decoded;
    } catch (error) {
      // 토큰이 유효하지 않은 경우
      return null;
    }
  }

  /**
   * Authorization 헤더에서 토큰을 추출합니다.
   */
  extractTokenFromHeader(authHeader: string | undefined): string | null {
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }

    return authHeader.substring(7); // 'Bearer ' 제거
  }

  /**
   * 사용자 정보를 기반으로 임시 User 객체를 생성합니다.
   */
  createUserFromToken(payload: TokenPayload): User {
    return {
      id: payload.userId,
      name: payload.userName || `User_${payload.userId.substring(0, 8)}`,
      role: payload.role,
      connectedAt: new Date(),
    };
  }

  /**
   * 토큰이 유효한지 확인하고 사용자 정보를 반환합니다.
   */
  authenticateUser(token: string): User | null {
    const payload = this.verifyToken(token);
    if (!payload) {
      return null;
    }

    return this.createUserFromToken(payload);
  }
}
