import * as fs from "fs";
import path from "path";

/**
 * Enhanced Logging System
 * Provides structured logging with correlation IDs, log levels, and file output
 */

export enum LogLevel {
  DEBUG = "DEBUG",
  INFO = "INFO",
  WARN = "WARN",
  ERROR = "ERROR",
}

export interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  message: string;
  correlationId?: string;
  userId?: string;
  roomId?: string;
  component?: string;
  metadata?: Record<string, any>;
  stack?: string;
}

export interface LoggerConfig {
  level: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  filePath?: string;
  maxFileSize: number; // in bytes
  maxFiles: number;
  enableCorrelation: boolean;
}

export class Logger {
  private static instance: Logger;
  private config: LoggerConfig;
  private correlationId?: string;
  private logs: LogEntry[] = [];
  private fileHandle: any = null;
  private fileStats: { size: number; lines: number } = { size: 0, lines: 0 };

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = {
      level: LogLevel.INFO,
      enableConsole: true,
      enableFile: false,
      maxFileSize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
      enableCorrelation: true,
      ...config,
    };
  }

  static getInstance(config?: Partial<LoggerConfig>): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger(config);
    }
    return Logger.instance;
  }

  /**
   * Set correlation ID for log tracing
   */
  setCorrelationId(id: string): void {
    this.correlationId = id;
  }

  /**
   * Generate new correlation ID
   */
  generateCorrelationId(): string {
    return `corr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Create log entry
   */
  private createLogEntry(
    level: LogLevel,
    message: string,
    options: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
      stack?: string;
    } = {},
  ): LogEntry {
    const correlationId = options.correlationId || this.correlationId;
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      message,
      correlationId,
      userId: options.userId,
      roomId: options.roomId,
      component: options.component,
      metadata: options.metadata,
      stack: options.stack,
    };

    this.logs.push(entry);
    return entry;
  }

  /**
   * Log with level check
   */
  private log(
    level: LogLevel,
    message: string,
    options?: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
      stack?: string;
    },
  ): void {
    // Check if level is enabled
    if (this.shouldLog(level)) {
      const entry = this.createLogEntry(level, message, options);
      this.outputLog(entry);
    }
  }

  /**
   * Check if log level should be processed
   */
  private shouldLog(level: LogLevel): boolean {
    const levels = Object.values(LogLevel);
    const currentLevelIndex = levels.indexOf(this.config.level);
    const requestLevelIndex = levels.indexOf(level);
    const shouldLog = requestLevelIndex >= currentLevelIndex;

    if (!shouldLog) {
      console.debug(`Logger: Skipping ${level} log, current level is ${this.config.level}`);
    }

    return shouldLog;
  }

  /**
   * Output log entry
   */
  private outputLog(entry: LogEntry): void {
    console.debug(
      `Logger: Outputting log entry - level=${entry.level}, console=${this.config.enableConsole}, file=${this.config.enableFile}`,
    );

    if (this.config.enableConsole) {
      this.outputToConsole(entry);
    }

    if (this.config.enableFile) {
      this.outputToFile(entry);
    }
  }

  /**
   * Output to console with color coding
   */
  private outputToConsole(entry: LogEntry): void {
    const timestamp = entry.timestamp.toISOString();
    const prefix = `[${timestamp}] [${entry.level}]`;
    const correlationInfo = entry.correlationId ? `[${entry.correlationId}]` : "";
    const componentInfo = entry.component ? `[${entry.component}]` : "";
    const userRoomInfo =
      entry.userId || entry.roomId
        ? `[${entry.userId || "unknown"}:${entry.roomId || "unknown"}]`
        : "";

    const fullPrefix = `${prefix} ${correlationInfo} ${componentInfo} ${userRoomInfo}`.trim();

    let logMethod: typeof console.log;
    switch (entry.level) {
      case LogLevel.DEBUG:
        logMethod = console.debug;
        break;
      case LogLevel.INFO:
        logMethod = console.log;
        break;
      case LogLevel.WARN:
        logMethod = console.warn;
        break;
      case LogLevel.ERROR:
        logMethod = console.error;
        break;
    }

    const message = entry.metadata
      ? `${fullPrefix} ${entry.message} ${JSON.stringify(entry.metadata)}`
      : `${fullPrefix} ${entry.message}`;

    logMethod(message);

    // Output stack trace for errors
    if (entry.stack) {
      console.debug(`🔍 Stack trace: ${entry.stack}`);
    }
  }

  /**
   * Output to file with rotation
   */
  private async outputToFile(entry: LogEntry): Promise<void> {
    if (!this.config.filePath) return;

    try {
      const dir = path.dirname(this.config.filePath);
      await fs.promises.mkdir(dir, { recursive: true });

      const logLine = this.formatLogLine(entry);
      const data = logLine + "\n";

      // Check if we need to rotate file
      if (this.fileStats.size + data.length > this.config.maxFileSize) {
        await this.rotateFile();
      }

      // Write to file using fs.appendFile
      await fs.promises.appendFile(this.config.filePath, data, "utf8");

      this.fileStats.size += data.length;
      this.fileStats.lines++;
    } catch (error) {
      console.error(`Failed to write to log file:`, error);
      console.error(`File path: ${this.config.filePath}`);
      console.error(
        `File stats before write: size=${this.fileStats.size}, lines=${this.fileStats.lines}`,
      );
    }
  }

  /**
   * Format log line for file output
   */
  private formatLogLine(entry: LogEntry): string {
    const timestamp = entry.timestamp.toISOString();
    const parts = [
      timestamp,
      entry.level,
      entry.correlationId || "-",
      entry.component || "-",
      entry.userId || "-",
      entry.roomId || "-",
      entry.message,
    ];

    if (entry.metadata) {
      parts.push(JSON.stringify(entry.metadata));
    }

    return parts.join(" | ");
  }

  /**
   * Open log file
   */
  private async openLogFile(): Promise<void> {
    if (!this.config.filePath) return;

    try {
      const dir = path.dirname(this.config.filePath);
      await fs.promises.mkdir(dir, { recursive: true });

      // Check if file exists
      try {
        const fileInfo = await fs.promises.stat(this.config.filePath);
        this.fileStats.size = fileInfo.size;
        const lines = await this.countLines();
        this.fileStats.lines = lines;
      } catch {
        // File doesn't exist, create it
        this.fileStats.size = 0;
        this.fileStats.lines = 0;
      }
    } catch (error) {
      console.error(`Failed to open log file:`, error);
    }
  }

  /**
   * Count lines in file
   */
  private async countLines(): Promise<number> {
    if (!this.config.filePath) return 0;

    try {
      const content = await fs.promises.readFile(this.config.filePath, "utf8");
      return content.split("\n").length;
    } catch {
      return 0;
    }
  }

  /**
   * Rotate log file when size limit reached
   */
  private async rotateFile(): Promise<void> {
    if (!this.config.filePath) return;

    const baseName = this.config.filePath.replace(/\.[^/.]+$/, "");
    const extension = this.config.filePath.split(".").pop() || "log";

    // Remove oldest file if we're at max files
    if (this.fileStats.lines > this.config.maxFiles) {
      const oldestFile = `${baseName}.${this.config.maxFiles}.${extension}`;
      try {
        await fs.promises.unlink(oldestFile);
      } catch (error) {
        console.error(`Failed to remove oldest log file:`, error);
      }
    }

    // Shift existing files
    for (let i = this.config.maxFiles - 1; i > 0; i--) {
      const oldFile = `${baseName}.${i}.${extension}`;
      const newFile = `${baseName}.${i + 1}.${extension}`;

      try {
        await fs.promises.rename(oldFile, newFile);
      } catch (error) {
        // File doesn't exist, which is fine
      }
    }

    // Create new file
    try {
      const dir = path.dirname(this.config.filePath);
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(this.config.filePath, "");
      this.fileStats.size = 0;
      this.fileStats.lines = 0;
    } catch (error) {
      console.error(`Failed to create new log file:`, error);
    }
  }

  // Public logging methods
  debug(
    message: string,
    options?: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
    },
  ): void {
    this.log(LogLevel.DEBUG, message, options);
  }

  info(
    message: string,
    options?: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
    },
  ): void {
    this.log(LogLevel.INFO, message, options);
  }

  warn(
    message: string,
    options?: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
    },
  ): void {
    this.log(LogLevel.WARN, message, options);
  }

  error(
    message: string,
    error?: Error | unknown,
    options?: {
      correlationId?: string;
      userId?: string;
      roomId?: string;
      component?: string;
      metadata?: Record<string, any>;
    },
  ): void {
    const stack = error instanceof Error ? error.stack : undefined;
    const metadata = options?.metadata || {};

    if (error instanceof Error) {
      metadata.error = {
        name: error.name,
        message: error.message,
        stack: error.stack,
      };
    }

    this.log(LogLevel.ERROR, message, {
      ...options,
      stack,
      metadata,
    });
  }

  /**
   * Get log statistics
   */
  getStats(): {
    totalLogs: number;
    logsByLevel: Record<LogLevel, number>;
    recentLogs: LogEntry[];
    fileSize: number;
    fileLines: number;
  } {
    const logsByLevel = Object.values(LogLevel).reduce(
      (acc, level) => {
        acc[level] = this.logs.filter((log) => log.level === level).length;
        return acc;
      },
      {} as Record<LogLevel, number>,
    );

    const recentLogs = this.logs.slice(-100); // Last 100 logs

    return {
      totalLogs: this.logs.length,
      logsByLevel,
      recentLogs,
      fileSize: this.fileStats.size,
      fileLines: this.fileStats.lines,
    };
  }

  /**
   * Clear log history
   */
  clearLogs(): void {
    this.logs = [];
  }

  /**
   * Set new configuration
   */
  setConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): LoggerConfig {
    return { ...this.config };
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    if (this.fileHandle) {
      this.fileHandle.close();
      this.fileHandle = null;
    }
  }
}

/**
 * Create logger instance with default configuration
 */
export function createLogger(config?: Partial<LoggerConfig>): Logger {
  return Logger.getInstance(config);
}

/**
 * Create room-aware logger
 */
export function createRoomLogger(
  userId: string,
  roomId: string,
  config?: Partial<LoggerConfig>,
): Logger {
  const logger = Logger.getInstance(config);
  return logger;
}

/**
 * Create component-aware logger
 */
export function createComponentLogger(component: string, config?: Partial<LoggerConfig>): Logger {
  const logger = Logger.getInstance(config);
  return logger;
}
