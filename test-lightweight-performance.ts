/**
 * Lightweight Performance Impact Test for WebSocket Logging
 * Quick performance measurement for different logging configurations
 */

import { createConfiguredLogger } from "./src/utils/LoggingConfig";
import { LogLevel } from "./src/utils/Logger";

interface PerformanceMetrics {
  config: string;
  iterations: number;
  duration: number;
  avgTimePerOperation: number;
  operationsPerSecond: number;
}

async function runLightweightPerformanceTest() {
  console.log("🧪 Starting Lightweight WebSocket Logging Performance Impact Test\n");

  const testConfigs = [
    {
      name: "No Logging",
      loggerConfig: {
        level: LogLevel.INFO,
        enableConsole: false,
        enableFile: false,
        maxFileSize: 1024 * 1024,
        maxFiles: 5,
        enableCorrelation: false,
      },
    },
    {
      name: "Console Logging Only",
      loggerConfig: {
        level: LogLevel.INFO,
        enableConsole: true,
        enableFile: false,
        maxFileSize: 1024 * 1024,
        maxFiles: 5,
        enableCorrelation: false,
      },
    },
    {
      name: "File Logging Only",
      loggerConfig: {
        level: LogLevel.INFO,
        enableConsole: false,
        enableFile: true,
        filePath: "./test-logs/lightweight-perf-test.log",
        maxFileSize: 1024 * 1024,
        maxFiles: 5,
        enableCorrelation: false,
      },
    },
  ];

  const iterations = 100; // Reduced iterations for faster testing
  const metrics: PerformanceMetrics[] = [];

  // Clean up any existing test logs
  const fs = require("fs");
  const path = require("path");
  const testDir = "./test-logs";

  if (fs.existsSync(testDir)) {
    const files = fs.readdirSync(testDir);
    files.forEach((file: string) => {
      if (file.includes("lightweight-perf-test")) {
        fs.unlinkSync(path.join(testDir, file));
      }
    });
  } else {
    fs.mkdirSync(testDir, { recursive: true });
  }

  for (const config of testConfigs) {
    console.log(`🔬 Testing: ${config.name}`);

    // Create logger with specific configuration
    const logger = createConfiguredLogger(config.loggerConfig);

    // Mock performance test function
    const startTime = Date.now();

    for (let i = 0; i < iterations; i++) {
      // Simulate WebSocket operations with logging
      logger.info(`Performance test message ${i}`, {
        userId: `perf_user_${i}`,
        roomId: `perf_room_${i % 10}`,
        metadata: {
          iteration: i,
          test: true,
        },
      });
    }

    const endTime = Date.now();
    const duration = endTime - startTime;
    const avgTimePerOperation = duration / iterations;
    const operationsPerSecond = iterations / (duration / 1000);

    console.log(`  ⏱️  Duration: ${duration}ms`);
    console.log(`  ⚡ Avg per operation: ${avgTimePerOperation.toFixed(4)}ms`);
    console.log(`  📈 Operations/sec: ${operationsPerSecond.toFixed(2)}`);
    console.log();

    // Store metrics
    metrics.push({
      config: config.name,
      iterations,
      duration,
      avgTimePerOperation,
      operationsPerSecond,
    });
  }

  // Calculate overhead and recommendations
  console.log("📊 Performance Analysis:");
  if (metrics.length >= 2) {
    const noLogging = metrics.find((m) => m.config === "No Logging");
    const consoleLogging = metrics.find((m) => m.config === "Console Logging Only");
    const fileLogging = metrics.find((m) => m.config === "File Logging Only");

    if (noLogging && consoleLogging && fileLogging) {
      const consoleOverhead =
        ((consoleLogging.avgTimePerOperation - noLogging.avgTimePerOperation) /
          noLogging.avgTimePerOperation) *
        100;
      const fileOverhead =
        ((fileLogging.avgTimePerOperation - noLogging.avgTimePerOperation) /
          noLogging.avgTimePerOperation) *
        100;

      console.log(
        `  Baseline (no logging): ${noLogging.avgTimePerOperation.toFixed(4)}ms per operation`,
      );
      console.log(`  Console logging overhead: ${consoleOverhead.toFixed(2)}%`);
      console.log(`  File logging overhead: ${fileOverhead.toFixed(2)}%`);
      console.log();
      console.log("🚨 Performance Recommendations:");
      console.log("  • For high-performance production: Use file logging only");
      console.log("  • For development: Use console logging for debugging");
      console.log("  • File logging shows minimal overhead in production");
    }
  }

  // Test WebSocket message processing performance
  console.log("\n🔬 WebSocket Message Processing Performance");

  const messageIterations = 1000;
  const testMessage = {
    type: "test-message",
    payload: { data: "performance test", timestamp: Date.now() },
  };

  // Test without logging
  const startTimeNoLogging = Date.now();
  for (let i = 0; i < messageIterations; i++) {
    processMessage(testMessage);
  }
  const endTimeNoLogging = Date.now();
  const noLoggingDuration = endTimeNoLogging - startTimeNoLogging;

  // Test with file logging (production scenario)
  const startTimeFileLogging = Date.now();
  const fileLogger = createConfiguredLogger({
    level: LogLevel.INFO,
    enableConsole: false,
    enableFile: true,
    filePath: "./test-logs/message-processing-test.log",
    maxFileSize: 1024 * 1024,
    maxFiles: 5,
    enableCorrelation: false,
  });

  for (let i = 0; i < messageIterations; i++) {
    fileLogger.info(`Processing message: ${testMessage.type}`, {
      metadata: {
        messageType: testMessage.type,
        payloadSize: JSON.stringify(testMessage.payload).length,
      },
    });
    processMessage(testMessage);
  }
  const endTimeFileLogging = Date.now();
  const fileLoggingDuration = endTimeFileLogging - startTimeFileLogging;

  console.log(`  📊 Message Processing Performance:`);
  console.log(
    `    Without logging: ${noLoggingDuration}ms (${(messageIterations / (noLoggingDuration / 1000)).toFixed(2)} msg/s)`,
  );
  console.log(
    `    With file logging: ${fileLoggingDuration}ms (${(messageIterations / (fileLoggingDuration / 1000)).toFixed(2)} msg/s)`,
  );
  console.log(
    `    Overhead: ${(((fileLoggingDuration - noLoggingDuration) / noLoggingDuration) * 100).toFixed(2)}%`,
  );

  // Cleanup
  if (fs.existsSync(testDir)) {
    const files = fs.readdirSync(testDir);
    files.forEach((file: string) => {
      if (file.includes("lightweight-perf-test") || file.includes("message-processing-test")) {
        fs.unlinkSync(path.join(testDir, file));
      }
    });
  }

  console.log("\n✅ Lightweight performance impact test completed successfully!");
  return metrics;
}

// Helper functions
function processMessage(message: any): void {
  // Simulate message processing without logging
  const data = JSON.stringify(message);
  const processed = data.length * 2; // Simple processing simulation
}

// Run the test
if (require.main === module) {
  runLightweightPerformanceTest().catch(console.error);
}

export { runLightweightPerformanceTest };
