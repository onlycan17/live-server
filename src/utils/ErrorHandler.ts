/**
 * Enhanced Error Handling and Retry System
 * Provides comprehensive error handling with retry logic for role switching operations
 */

import { Logger, createComponentLogger } from "./Logger.js";

export interface ErrorContext {
  userId: string;
  roomId: string;
  operation: string;
  attempt: number;
  maxAttempts: number;
  lastError?: RoleSwitchError;
}

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffFactor: number;
}

export class RoleSwitchError extends Error {
  public code!: string;
  public context!: ErrorContext;
  public isRetryable!: boolean;
  public severity!: "low" | "medium" | "high" | "critical";
  public timestamp!: Date;

  constructor(message: string) {
    super(message);
    this.name = "RoleSwitchError";
  }
}

export class ErrorHandler {
  private static instance: ErrorHandler;
  private retryOptions: RetryOptions = {
    maxAttempts: 3,
    baseDelayMs: 1000,
    maxDelayMs: 10000,
    backoffFactor: 2,
  };

  private roleSwitchAttempts: Map<string, number> = new Map();
  private roleSwitchErrors: Map<string, RoleSwitchError[]> = new Map();
  private logger: Logger;

  private constructor() {
    this.logger = createComponentLogger("ErrorHandler");
  }

  static getInstance(): ErrorHandler {
    if (!ErrorHandler.instance) {
      ErrorHandler.instance = new ErrorHandler();
    }
    return ErrorHandler.instance;
  }

  /**
   * Create a structured role switching error
   */
  createRoleSwitchError(
    message: string,
    code: string,
    context: ErrorContext,
    isRetryable: boolean = true,
    severity: "low" | "medium" | "high" | "critical" = "medium",
  ): RoleSwitchError {
    const error = new RoleSwitchError(message);
    error.code = code;
    error.context = context;
    error.isRetryable = isRetryable;
    error.severity = severity;
    error.timestamp = new Date();

    this.logError(error);

    // Log with enhanced logger
    this.logger.error(`Role switch error: ${code} - ${message}`, error, {
      correlationId: context.userId,
      userId: context.userId,
      roomId: context.roomId,
      component: "ErrorHandler",
      metadata: {
        code,
        operation: context.operation,
        attempt: context.attempt,
        maxAttempts: context.maxAttempts,
      },
    });

    return error;
  }

  /**
   * Calculate delay for retry operation using exponential backoff
   */
  calculateRetryDelay(
    attempt: number,
    baseDelayMs: number = this.retryOptions.baseDelayMs,
  ): number {
    const delay = baseDelayMs * Math.pow(this.retryOptions.backoffFactor, attempt - 1);
    return Math.min(delay, this.retryOptions.maxDelayMs);
  }

  /**
   * Check if an operation should be retried
   */
  shouldRetry(error: RoleSwitchError, attempt: number): boolean {
    return error.isRetryable && attempt < this.retryOptions.maxAttempts;
  }

  /**
   * Get the current attempt count for a user's role switch operation
   */
  getRoleSwitchAttempt(userId: string, roomId: string): number {
    const key = `${userId}:${roomId}`;
    return this.roleSwitchAttempts.get(key) || 0;
  }

  /**
   * Increment role switch attempt count
   */
  incrementRoleSwitchAttempt(userId: string, roomId: string): void {
    const key = `${userId}:${roomId}`;
    this.roleSwitchAttempts.set(key, (this.roleSwitchAttempts.get(key) || 0) + 1);
  }

  /**
   * Reset role switch attempt count
   */
  resetRoleSwitchAttempt(userId: string, roomId: string): void {
    const key = `${userId}:${roomId}`;
    this.roleSwitchAttempts.delete(key);
  }

  /**
   * Get all errors for a specific role switch operation
   */
  getRoleSwitchErrors(userId: string, roomId: string): RoleSwitchError[] {
    const key = `${userId}:${roomId}`;
    return this.roleSwitchErrors.get(key) || [];
  }

  /**
   * Add error to role switch error history
   */
  addRoleSwitchError(userId: string, roomId: string, error: RoleSwitchError): void {
    const key = `${userId}:${roomId}`;
    const errors = this.roleSwitchErrors.get(key) || [];
    errors.push(error);
    this.roleSwitchErrors.set(key, errors);
  }

  /**
   * Clear error history for a role switch operation
   */
  clearRoleSwitchErrors(userId: string, roomId: string): void {
    const key = `${userId}:${roomId}`;
    this.roleSwitchErrors.delete(key);
  }

  /**
   * Log error with appropriate severity
   */
  private logError(error: RoleSwitchError): void {
    const timestamp = error.timestamp.toISOString();
    const message = `[${timestamp}] [${error.severity.toUpperCase()}] [${error.code}] ${error.message}`;

    switch (error.severity) {
      case "critical":
        console.error(`🚨 CRITICAL: ${message}`);
        if (error.context) {
          console.error(`🚨 Context:`, error.context);
        }
        break;
      case "high":
        console.error(`❌ HIGH: ${message}`);
        if (error.context) {
          console.error(`❌ Context:`, error.context);
        }
        break;
      case "medium":
        console.warn(`⚠️ MEDIUM: ${message}`);
        break;
      case "low":
        console.log(`📝 LOW: ${message}`);
        break;
    }

    // Log stack trace for errors
    if (error.stack) {
      console.debug(`🔍 Stack trace: ${error.stack}`);
    }
  }

  /**
   * Check if user has exceeded retry limits
   */
  hasExceededRetryLimit(userId: string, roomId: string): boolean {
    const attempt = this.getRoleSwitchAttempt(userId, roomId);
    const errors = this.getRoleSwitchErrors(userId, roomId);
    const recentErrors = errors.filter(
      (error) => Date.now() - error.timestamp.getTime() < 60000, // Last minute
    );

    return attempt >= this.retryOptions.maxAttempts || recentErrors.length >= 5;
  }

  /**
   * Get error statistics for monitoring
   */
  getErrorStats(): {
    totalErrors: number;
    errorsBySeverity: Record<string, number>;
    retryableErrors: number;
    nonRetryableErrors: number;
  } {
    const allErrors = Array.from(this.roleSwitchErrors.values()).flat();

    return {
      totalErrors: allErrors.length,
      errorsBySeverity: allErrors.reduce(
        (acc, error) => {
          acc[error.severity] = (acc[error.severity] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
      retryableErrors: allErrors.filter((e) => e.isRetryable).length,
      nonRetryableErrors: allErrors.filter((e) => !e.isRetryable).length,
    };
  }

  /**
   * Cleanup old error data
   */
  cleanupOldData(maxAgeMs: number = 3600000): void {
    // 1 hour default
    const cutoff = Date.now() - maxAgeMs;

    this.roleSwitchErrors.forEach((errors, key) => {
      const filteredErrors = errors.filter((error) => error.timestamp.getTime() > cutoff);

      if (filteredErrors.length === 0) {
        this.roleSwitchErrors.delete(key);
      } else {
        this.roleSwitchErrors.set(key, filteredErrors);
      }
    });

    // Also clean up old attempt data
    this.roleSwitchAttempts.forEach((attempts, key) => {
      // Keep attempt data for active operations (last 5 minutes)
      if (attempts > 0) {
        return;
      }
      this.roleSwitchAttempts.delete(key);
    });
  }
}

/**
 * Retry wrapper for role switching operations
 */
export async function withRetry<T>(
  operation: (context: ErrorContext) => Promise<T>,
  context: ErrorContext,
  errorHandler: ErrorHandler = ErrorHandler.getInstance(),
): Promise<T> {
  const logger = createComponentLogger("RetryWrapper");
  let lastError: RoleSwitchError | undefined;

  for (let attempt = 1; attempt <= context.maxAttempts; attempt++) {
    try {
      context.attempt = attempt;

      logger.info(`Starting ${context.operation} attempt ${attempt}/${context.maxAttempts}`, {
        correlationId: context.userId,
        userId: context.userId,
        roomId: context.roomId,
        metadata: { operation: context.operation, attempt },
      });

      // Check if we should retry
      if (attempt > 1 && lastError && !errorHandler.shouldRetry(lastError, attempt)) {
        logger.warn(`Retry limit reached for ${context.operation}`, {
          correlationId: context.userId,
          userId: context.userId,
          roomId: context.roomId,
          metadata: { operation: context.operation, attempt, lastError: lastError.code },
        });
        throw lastError;
      }

      // Check if user has exceeded retry limits
      if (errorHandler.hasExceededRetryLimit(context.userId, context.roomId)) {
        logger.warn(`Rate limit exceeded for user ${context.userId}`, {
          correlationId: context.userId,
          userId: context.userId,
          roomId: context.roomId,
          metadata: { operation: context.operation },
        });
        const rateLimitError = errorHandler.createRoleSwitchError(
          "Role switch rate limit exceeded",
          "RATE_LIMIT_EXCEEDED",
          context,
          false,
          "high",
        );
        throw rateLimitError;
      }

      // Increment attempt counter
      errorHandler.incrementRoleSwitchAttempt(context.userId, context.roomId);

      // Execute the operation
      const result = await operation(context);

      // Clear error history on success
      errorHandler.clearRoleSwitchErrors(context.userId, context.roomId);
      errorHandler.resetRoleSwitchAttempt(context.userId, context.roomId);

      logger.info(`Successfully completed ${context.operation}`, {
        correlationId: context.userId,
        userId: context.userId,
        roomId: context.roomId,
        metadata: { operation: context.operation, attempt: context.attempt },
      });

      return result;
    } catch (error: any) {
      logger.error(`Attempt ${attempt} failed for ${context.operation}`, error, {
        correlationId: context.userId,
        userId: context.userId,
        roomId: context.roomId,
        metadata: { operation: context.operation, attempt },
      });

      if (error instanceof RoleSwitchError) {
        lastError = error;
        errorHandler.addRoleSwitchError(context.userId, context.roomId, error);

        if (errorHandler.shouldRetry(error, attempt)) {
          const delay = errorHandler.calculateRetryDelay(attempt);
          logger.info(`Retrying ${context.operation} in ${delay}ms`, {
            correlationId: context.userId,
            userId: context.userId,
            roomId: context.roomId,
            metadata: { operation: context.operation, attempt, delay },
          });

          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        } else {
          logger.error(`Final attempt failed for ${context.operation}`, error, {
            correlationId: context.userId,
            userId: context.userId,
            roomId: context.roomId,
            metadata: { operation: context.operation, attempt, final: true },
          });
          throw error;
        }
      } else {
        // Wrap non-role-switch errors
        const wrappedError = errorHandler.createRoleSwitchError(
          error instanceof Error ? error.message : String(error),
          "UNKNOWN_ERROR",
          context,
          true,
          "high",
        );
        logger.error(`Unknown error in ${context.operation}`, error, {
          correlationId: context.userId,
          userId: context.userId,
          roomId: context.roomId,
          metadata: { operation: context.operation, attempt },
        });
        throw wrappedError;
      }
    }
  }

  // This should never be reached, but TypeScript wants a return
  throw lastError!;
}

// Export common error codes
export const ERROR_CODES = {
  USER_NOT_FOUND_IN_ROOM: "USER_NOT_FOUND_IN_ROOM",
  ALREADY_HAS_ROLE: "ALREADY_HAS_ROLE",
  ROLE_SWITCH_FAILED: "ROLE_SWITCH_FAILED",
  ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  INVALID_ROLE: "INVALID_ROLE",
  WEBSOCKET_ERROR: "WEBSOCKET_ERROR",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;
