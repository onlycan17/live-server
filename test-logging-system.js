async function testLoggingSystem() {
  const { Logger, LogLevel, createComponentLogger, createRoomLogger } =
    await import("./src/utils/Logger.js");
  console.log("🧪 Testing Enhanced Logging System\n");

  // Create a logger with file output enabled
  const logger = Logger.getInstance({
    level: LogLevel.DEBUG,
    enableConsole: true,
    enableFile: true,
    filePath: "./test-logs.log",
    maxFileSize: 1024, // 1KB for testing
    maxFiles: 3,
    enableCorrelation: true,
  });

  console.log("✅ Logger instance created");

  // Test correlation IDs
  const correlationId = logger.generateCorrelationId();
  logger.setCorrelationId(correlationId);

  console.log("✅ Correlation ID set:", correlationId);

  // Test different log levels
  logger.debug("Debug message with metadata", {
    userId: "user123",
    roomId: "room456",
    component: "test",
    metadata: { test: true },
  });

  logger.info("Info message with room context", {
    userId: "user123",
    roomId: "room456",
    component: "WebSocketHandler",
    metadata: { action: "connection-established" },
  });

  logger.warn("Warning message for rate limiting", {
    userId: "user123",
    roomId: "room456",
    component: "ErrorHandler",
    metadata: {
      action: "retry-attempt",
      attempt: 2,
      maxAttempts: 3,
    },
  });

  const testError = new Error("Test error message");
  logger.error("Error occurred with stack trace", testError, {
    userId: "user123",
    roomId: "room456",
    component: "ConnectionManager",
    metadata: {
      action: "connection-failed",
      attempt: 3,
      maxAttempts: 5,
    },
  });

  // Test component-specific loggers
  const wsLogger = createComponentLogger("WebSocketHandler");
  wsLogger.info("WebSocket-specific log", {
    userId: "user123",
    roomId: "room456",
    metadata: { event: "message-received" },
  });

  const roomLogger = createRoomLogger("user123", "room456");
  roomLogger.info("Room-specific log", {
    metadata: {
      action: "user-joined",
      totalUsers: 4,
    },
  });

  // Test log statistics
  const stats = logger.getStats();
  console.log("\n📊 Logging Statistics:");
  console.log("- Total logs:", stats.totalLogs);
  console.log("- Logs by level:", stats.logsByLevel);
  console.log("- File size:", stats.fileSize, "bytes");
  console.log("- File lines:", stats.fileLines);

  // Test error handling
  console.log("\n🔧 Testing error scenarios...");

  try {
    throw new Error("Test error for logging");
  } catch (error) {
    logger.error("Caught exception", error, {
      userId: "user789",
      roomId: "room999",
      component: "test-handler",
    });
  }

  console.log("\n✅ Logging system test completed!");
  console.log("📝 Check test-logs.log for file output");

  // Cleanup
  await logger.cleanup();
}

testLoggingSystem().catch(console.error);
