const { Logger, LogLevel } = require("./dist/utils/Logger.js");

function testLoggingSystem() {
  console.log("🧪 Testing Enhanced Logging System\n");

  // Create a logger with basic configuration
  const logger = Logger.getInstance({
    level: LogLevel.DEBUG,
    enableConsole: true,
    enableFile: false, // Disable file for simple testing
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

  // Test log statistics
  const stats = logger.getStats();
  console.log("\n📊 Logging Statistics:");
  console.log("- Total logs:", stats.totalLogs);
  console.log("- Logs by level:", stats.logsByLevel);

  console.log("\n✅ Logging system test completed successfully!");
}

testLoggingSystem();
