/**
 * Production Logging Configuration
 * Environment-specific logging configurations for different deployment scenarios
 */

import { LogLevel } from "./Logger";

/**
 * Environment-specific logging configurations
 */
export enum Environment {
  DEVELOPMENT = "development",
  STAGING = "staging",
  PRODUCTION = "production",
}

/**
 * Base logging configuration interface
 */
export interface LoggingConfig {
  level: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  filePath?: string;
  maxFileSize: number; // in bytes
  maxFiles: number;
  enableCorrelation: boolean;
  enablePerformanceTracking?: boolean;
  enableStructuredLogging?: boolean;
}

/**
 * Development environment configuration
 * - Console logging only for fast feedback
 * - Debug level for detailed information
 * - Correlation IDs enabled for debugging
 */
export const developmentConfig: LoggingConfig = {
  level: LogLevel.DEBUG,
  enableConsole: true,
  enableFile: false, // Console only for development speed
  maxFileSize: 10 * 1024 * 1024, // 10MB
  maxFiles: 5,
  enableCorrelation: true,
  enablePerformanceTracking: true,
  enableStructuredLogging: true,
};

/**
 * Staging environment configuration
 * - Both console and file logging for debugging
 * - Debug level but with larger file sizes
 * - Correlation IDs enabled
 * - Performance tracking enabled
 */
export const stagingConfig: LoggingConfig = {
  level: LogLevel.DEBUG,
  enableConsole: true,
  enableFile: true,
  filePath: "./logs/staging.log",
  maxFileSize: 50 * 1024 * 1024, // 50MB
  maxFiles: 10,
  enableCorrelation: true,
  enablePerformanceTracking: true,
  enableStructuredLogging: true,
};

/**
 * Production environment configuration
 * - File logging only for performance
 * - Info level to reduce noise
 * - Smaller correlation IDs to minimize overhead
 * - Performance tracking disabled for minimal overhead
 */
export const productionConfig: LoggingConfig = {
  level: LogLevel.INFO,
  enableConsole: false, // File only for production
  enableFile: true,
  filePath: "./logs/production.log",
  maxFileSize: 100 * 1024 * 1024, // 100MB
  maxFiles: 20,
  enableCorrelation: true, // Enabled but optimized
  enablePerformanceTracking: false, // Disabled for production
  enableStructuredLogging: true,
};

/**
 * High-load production configuration
 * - Optimized for maximum throughput
 * - Minimal logging overhead
 * - Larger file sizes to reduce rotation frequency
 * - Error level logging only for critical issues
 */
export const highLoadProductionConfig: LoggingConfig = {
  level: LogLevel.ERROR,
  enableConsole: false,
  enableFile: true,
  filePath: "./logs/production-highload.log",
  maxFileSize: 500 * 1024 * 1024, // 500MB
  maxFiles: 50,
  enableCorrelation: false, // Disabled for high performance
  enablePerformanceTracking: false,
  enableStructuredLogging: false, // Disabled for performance
};

/**
 * Get configuration based on current environment
 * @param environment Node.js environment variable (process.env.NODE_ENV)
 * @returns Logging configuration for the specified environment
 */
export function getConfigByEnvironment(environment?: string): LoggingConfig {
  const env = environment || process.env.NODE_ENV || Environment.DEVELOPMENT;

  switch (env.toLowerCase()) {
    case Environment.PRODUCTION:
      return productionConfig;
    case Environment.STAGING:
      return stagingConfig;
    case Environment.DEVELOPMENT:
    default:
      return developmentConfig;
  }
}

/**
 * Get configuration for high-load scenarios
 * @param environment Node.js environment variable
 * @returns High-load optimized configuration
 */
export function getHighLoadConfig(environment?: string): LoggingConfig {
  const env = environment || process.env.NODE_ENV || Environment.DEVELOPMENT;

  if (env.toLowerCase() === Environment.PRODUCTION) {
    return highLoadProductionConfig;
  }

  // For non-production environments, use standard config
  return getConfigByEnvironment(env);
}

/**
 * Validate logging configuration
 * @param config Configuration to validate
 * @returns Validation result with errors if any
 */
export function validateConfig(config: LoggingConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!Object.values(LogLevel).includes(config.level)) {
    errors.push(`Invalid log level: ${config.level}`);
  }

  if (config.enableFile && !config.filePath) {
    errors.push("File logging enabled but no file path specified");
  }

  if (config.maxFileSize <= 0) {
    errors.push("Max file size must be greater than 0");
  }

  if (config.maxFiles <= 0) {
    errors.push("Max files must be greater than 0");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Create custom configuration by merging base config with overrides
 * @param baseConfig Base configuration to merge into
 * @param overrides Configuration overrides
 * @returns Merged configuration
 */
export function createCustomConfig(
  baseConfig: LoggingConfig,
  overrides: Partial<LoggingConfig>,
): LoggingConfig {
  return {
    ...baseConfig,
    ...overrides,
    // Ensure nested objects are merged properly
    filePath: overrides.filePath || baseConfig.filePath,
  };
}

/**
 * Configuration presets for common scenarios
 */
export const ConfigPresets = {
  // Debug and development
  debug: developmentConfig,

  // Standard staging
  staging: stagingConfig,

  // Standard production
  production: productionConfig,

  // High-performance production
  highLoad: highLoadProductionConfig,

  // Minimal logging (emergency mode)
  minimal: {
    ...productionConfig,
    level: LogLevel.ERROR,
    enableCorrelation: false,
    enablePerformanceTracking: false,
    enableStructuredLogging: false,
  },

  // Full logging (diagnostic mode)
  full: {
    ...stagingConfig,
    level: LogLevel.DEBUG,
    enableConsole: true,
    enableFile: true,
    enablePerformanceTracking: true,
    enableStructuredLogging: true,
  },
};

/**
 * Environment detection utilities
 */
export class EnvironmentDetector {
  /**
   * Detect if running in production
   */
  static isProduction(): boolean {
    return process.env.NODE_ENV === Environment.PRODUCTION;
  }

  /**
   * Detect if running in staging
   */
  static isStaging(): boolean {
    return process.env.NODE_ENV === Environment.STAGING;
  }

  /**
   * Detect if running in development
   */
  static isDevelopment(): boolean {
    return process.env.NODE_ENV === Environment.DEVELOPMENT || !process.env.NODE_ENV;
  }

  /**
   * Detect if running in high-load scenario
   */
  static isHighLoad(): boolean {
    return process.env.HIGH_LOAD === "true" || process.env.NODE_ENV === Environment.PRODUCTION;
  }
}

/**
 * Auto-detect configuration based on environment and system conditions
 */
export function autoDetectConfig(): LoggingConfig {
  if (EnvironmentDetector.isHighLoad()) {
    return getHighLoadConfig();
  }

  return getConfigByEnvironment();
}

/**
 * Configuration factory with environment detection
 */
export class LoggingConfigFactory {
  static create(): LoggingConfig {
    return autoDetectConfig();
  }

  static createForEnvironment(env: Environment): LoggingConfig {
    return getConfigByEnvironment(env);
  }

  static createHighLoad(): LoggingConfig {
    return getHighLoadConfig();
  }

  static createCustom(overrides: Partial<LoggingConfig>): LoggingConfig {
    const baseConfig = autoDetectConfig();
    return createCustomConfig(baseConfig, overrides);
  }
}
