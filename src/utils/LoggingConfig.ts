import dotenv from "dotenv";
import { Logger, LogLevel, LoggerConfig } from "../utils/Logger";
import path from "path";

/**
 * Logging Configuration Manager
 * Handles environment-based logger configuration for different deployment scenarios
 */

export interface LoggingEnvironmentConfig {
  environment: "development" | "staging" | "production";
  logLevel: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  filePath?: string;
  maxFileSize: number;
  maxFiles: number;
  enableCorrelation: boolean;
  enableWebSocketEvents: boolean;
  enablePerformanceMetrics: boolean;
  enableErrorStackTraces: boolean;
}

/**
 * Load and validate logging configuration from environment variables
 */
export function loadLoggingConfig(): LoggingEnvironmentConfig {
  // Load environment variables
  dotenv.config();

  // Detect environment
  const environment = (process.env.NODE_ENV ||
    "development") as LoggingEnvironmentConfig["environment"];

  // Map environment to appropriate log level
  const defaultLogLevels = {
    development: LogLevel.DEBUG,
    staging: LogLevel.INFO,
    production: LogLevel.INFO,
  };

  // Parse log level from environment or use environment default
  const logLevel = parseLogLevel(process.env.LOG_LEVEL) || defaultLogLevels[environment];

  // Parse file size from environment (in bytes, default 10MB)
  const maxFileSize = parseFileSize(process.env.LOG_MAX_FILE_SIZE) || 10 * 1024 * 1024;

  // Parse max files from environment (default 5)
  const maxFiles = parseInt(process.env.LOG_MAX_FILES || "5", 10);

  // Build configuration
  const config: LoggingEnvironmentConfig = {
    environment,
    logLevel,
    enableConsole: parseBoolean(process.env.LOG_ENABLE_CONSOLE, true),
    enableFile: parseBoolean(process.env.LOG_ENABLE_FILE, false),
    filePath: process.env.LOG_FILE_PATH ? path.resolve(process.env.LOG_FILE_PATH) : undefined,
    maxFileSize,
    maxFiles,
    enableCorrelation: parseBoolean(process.env.LOG_ENABLE_CORRELATION, true),
    enableWebSocketEvents: parseBoolean(process.env.LOG_WEBSOCKET_EVENTS, true),
    enablePerformanceMetrics: parseBoolean(process.env.LOG_PERFORMANCE_METRICS, true),
    enableErrorStackTraces: parseBoolean(process.env.LOG_ERROR_STACK_TRACES, true),
  };

  // Validate configuration
  validateLoggingConfig(config);

  return config;
}

/**
 * Parse log level from string
 */
function parseLogLevel(level?: string): LogLevel | undefined {
  if (!level) return undefined;

  const normalized = level.toUpperCase();
  const validLevels = Object.values(LogLevel);

  return validLevels.includes(normalized as LogLevel) ? (normalized as LogLevel) : undefined;
}

/**
 * Parse file size from string (supports B, KB, MB, GB suffixes)
 */
function parseFileSize(size?: string): number | undefined {
  if (!size) return undefined;

  const normalized = size.toUpperCase().trim();

  // Handle different units
  const match = normalized.match(/^(\d+(?:\.\d+)?)(B|KB|MB|GB)?$/);
  if (!match) return undefined;

  const value = parseFloat(match[1]);
  const unit = match[2] || "B"; // Default to bytes

  const multipliers: Record<string, number> = {
    B: 1,
    KB: 1024,
    MB: 1024 * 1024,
    GB: 1024 * 1024 * 1024,
  };

  return value * (multipliers[unit] || 1);
}

/**
 * Parse boolean from string environment variable
 */
function parseBoolean(value?: string, defaultValue: boolean = false): boolean {
  if (value === undefined) return defaultValue;

  const normalized = value.toLowerCase().trim();
  return ["true", "1", "yes", "on"].includes(normalized);
}

/**
 * Validate logging configuration
 */
function validateLoggingConfig(config: LoggingEnvironmentConfig): void {
  const errors: string[] = [];

  // Validate log level
  const validLevels = Object.values(LogLevel);
  if (!validLevels.includes(config.logLevel)) {
    errors.push(`Invalid log level: ${config.logLevel}`);
  }

  // Validate file size
  if (config.maxFileSize <= 0) {
    errors.push(`Max file size must be positive: ${config.maxFileSize}`);
  }

  // Validate max files
  if (config.maxFiles <= 0) {
    errors.push(`Max files must be positive: ${config.maxFiles}`);
  }

  // Validate file path if file logging is enabled
  if (config.enableFile && !config.filePath) {
    errors.push("File path is required when file logging is enabled");
  }

  // Validate environment-specific settings
  if (config.environment === "production") {
    if (config.logLevel === LogLevel.DEBUG) {
      errors.push("DEBUG log level is not recommended for production");
    }

    if (!config.enableFile && !config.enableConsole) {
      errors.push("At least one output (console or file) must be enabled");
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid logging configuration: ${errors.join(", ")}`);
  }
}

/**
 * Create logger instance with environment configuration
 */
export function createConfiguredLogger(config?: Partial<LoggerConfig>): Logger {
  const envConfig = loadLoggingConfig();

  const loggerConfig: LoggerConfig = {
    level: envConfig.logLevel,
    enableConsole: envConfig.enableConsole,
    enableFile: envConfig.enableFile,
    filePath: envConfig.filePath,
    maxFileSize: envConfig.maxFileSize,
    maxFiles: envConfig.maxFiles,
    enableCorrelation: envConfig.enableCorrelation,
    ...config,
  };

  const logger = Logger.getInstance(loggerConfig);

  // Log initialization
  logger.info("Logger initialized", {
    metadata: {
      logLevel: envConfig.logLevel,
      enableConsole: envConfig.enableConsole,
      enableFile: envConfig.enableFile,
      filePath: envConfig.filePath ? path.basename(envConfig.filePath) : undefined,
      maxFileSize: envConfig.maxFileSize,
      maxFiles: envConfig.maxFiles,
    },
  });

  return logger;
}

/**
 * Create environment-specific logger configurations
 */
export function getEnvironmentSpecificConfig(): Record<string, Partial<LoggerConfig>> {
  return {
    development: {
      level: LogLevel.DEBUG,
      enableConsole: true,
      enableFile: false,
      enableCorrelation: true,
    },
    staging: {
      level: LogLevel.INFO,
      enableConsole: true,
      enableFile: true,
      maxFileSize: 50 * 1024 * 1024, // 50MB
      maxFiles: 10,
      enableCorrelation: true,
    },
    production: {
      level: LogLevel.INFO,
      enableConsole: false,
      enableFile: true,
      maxFileSize: 100 * 1024 * 1024, // 100MB
      maxFiles: 10,
      enableCorrelation: true,
    },
  };
}

/**
 * Get logging configuration summary for monitoring
 */
export function getLoggingConfigSummary(): LoggingEnvironmentConfig {
  const config = loadLoggingConfig();

  return {
    ...config,
    // Remove sensitive information for display
    filePath: config.filePath ? path.basename(config.filePath) : undefined,
  };
}
