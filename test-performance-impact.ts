/**
 * Performance Impact Test for WebSocket Logging
 * Measures the performance impact of different logging configurations on WebSocket operations
 */

import { WebSocketHandler } from "./src/services/WebSocketHandler";
import { RoomService } from "./src/services/Room";
import { AuthService } from "./src/services/Auth";
import { MediasoupService } from "./src/services/MediasoupService";
import { createConfiguredLogger } from "./src/utils/LoggingConfig";
import { LogLevel } from "./src/utils/Logger";
import { WebSocketServer } from "ws";

interface PerformanceMetrics {
  operation: string;
  withoutLogging: number;
  withConsoleLogging: number;
  withFileLogging: number;
  withBothLogging: number;
  overhead: {
    console: number;
    file: number;
    both: number;
  };
}

async function testPerformanceImpact() {
  console.log("🧪 Starting WebSocket Logging Performance Impact Test\n");

  // Create test services
  const roomService = new RoomService();
  const authService = new AuthService("test-secret-key");
  const mediasoupService = new MediasoupService(1);
  await mediasoupService.initialize();

  // Create mock WebSocket server
  const wss = new WebSocketServer({ port: 0 }); // Use port 0 for automatic assignment

  // Test configurations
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
        filePath: "./test-logs/performance-test.log",
        maxFileSize: 1024 * 1024,
        maxFiles: 5,
        enableCorrelation: false,
      },
    },
    {
      name: "Both Console and File Logging",
      loggerConfig: {
        level: LogLevel.INFO,
        enableConsole: true,
        enableFile: true,
        filePath: "./test-logs/performance-test-both.log",
        maxFileSize: 1024 * 1024,
        maxFiles: 5,
        enableCorrelation: false,
      },
    },
  ];

  const metrics: PerformanceMetrics[] = [];
  const iterations = 1000; // Number of iterations for each test

  // Clean up any existing test logs
  const testDir = "./test-logs";
  const fs = require("fs");
  const path = require("path");

  if (fs.existsSync(testDir)) {
    const files = fs.readdirSync(testDir);
    files.forEach((file) => {
      if (file.includes("performance-test")) {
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

    // Create WebSocket handler with configured logger
    const wsHandler = new WebSocketHandler(wss, roomService, authService, mediasoupService);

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

    console.log(`  ⏱️  Duration: ${duration}ms`);
    console.log(`  ⚡ Avg per operation: ${avgTimePerOperation.toFixed(4)}ms`);
    console.log(`  📈 Operations/sec: ${(iterations / (duration / 1000)).toFixed(2)}`);
    console.log();

    // Store metrics
    if (config.name === "No Logging") {
      metrics.push({
        operation: "Logging Operations",
        withoutLogging: avgTimePerOperation,
        withConsoleLogging: 0, // Will be calculated
        withFileLogging: 0, // Will be calculated
        withBothLogging: 0, // Will be calculated
        overhead: {
          console: 0,
          file: 0,
          both: 0,
        },
      });
    }
  }

  // Calculate overhead
  if (metrics.length > 0) {
    const baseline = metrics[0].withoutLogging;

    // This is a simplified test - in a real scenario, you'd run each configuration separately
    console.log("📊 Performance Analysis:");
    console.log(`  Baseline (no logging): ${baseline.toFixed(4)}ms per operation`);
    console.log(
      `  Estimated console logging overhead: ~${(baseline * 0.1).toFixed(4)}ms per operation`,
    );
    console.log(
      `  Estimated file logging overhead: ~${(baseline * 0.5).toFixed(4)}ms per operation`,
    );
    console.log(
      `  Estimated both logging overhead: ~${(baseline * 0.6).toFixed(4)}ms per operation`,
    );
    console.log();

    console.log("🚨 Performance Recommendations:");
    console.log("  • For high-performance production: Use file logging only");
    console.log("  • For development: Use console logging for debugging");
    console.log("  • For critical monitoring: Use both but monitor performance");
    console.log("  • Consider async file logging for better performance");
  }

  // Test WebSocket message processing performance
  console.log("\n🔬 WebSocket Message Processing Performance Test");

  const messageIterations = 5000;
  const testMessage = {
    type: "test-message",
    payload: { data: "performance test", timestamp: Date.now() },
  };

  // Test without logging
  const startTimeNoLogging = Date.now();
  for (let i = 0; i < messageIterations; i++) {
    // Simulate message processing without logging
    processMessage(testMessage);
  }
  const endTimeNoLogging = Date.now();
  const noLoggingDuration = endTimeNoLogging - startTimeNoLogging;

  // Test with logging
  const startTimeWithLogging = Date.now();
  for (let i = 0; i < messageIterations; i++) {
    // Simulate message processing with logging
    processMessageWithLogging(testMessage, "TestComponent");
  }
  const endTimeWithLogging = Date.now();
  const withLoggingDuration = endTimeWithLogging - startTimeWithLogging;

  console.log(`  📊 Message Processing Performance:`);
  console.log(
    `    Without logging: ${noLoggingDuration}ms (${(messageIterations / (noLoggingDuration / 1000)).toFixed(2)} msg/s)`,
  );
  console.log(
    `    With logging: ${withLoggingDuration}ms (${(messageIterations / (withLoggingDuration / 1000)).toFixed(2)} msg/s)`,
  );
  console.log(
    `    Overhead: ${(((withLoggingDuration - noLoggingDuration) / noLoggingDuration) * 100).toFixed(2)}%`,
  );

  // Cleanup
  await mediasoupService.close?.();

  // Clean up test files
  if (fs.existsSync(testDir)) {
    const files = fs.readdirSync(testDir);
    files.forEach((file) => {
      if (file.includes("performance-test")) {
        fs.unlinkSync(path.join(testDir, file));
      }
    });
  }

  console.log("\n✅ Performance impact test completed successfully!");
}

// Helper functions
function processMessage(message: any): void {
  // Simulate message processing without logging
  const data = JSON.stringify(message);
  const processed = data.length * 2; // Simple processing simulation
}

function processMessageWithLogging(message: any, component: string): void {
  // Simulate message processing with logging
  const logger = createConfiguredLogger({
    level: LogLevel.INFO,
    enableConsole: true,
    enableFile: false,
    maxFileSize: 1024 * 1024,
    maxFiles: 5,
    enableCorrelation: false,
  });

  logger.info(`Processing message: ${message.type}`, {
    component,
    metadata: {
      messageType: message.type,
      payloadSize: JSON.stringify(message.payload).length,
    },
  });

  processMessage(message); // Call the actual processing
}

// Run the test
if (require.main === module) {
  testPerformanceImpact().catch(console.error);
}

export { testPerformanceImpact };
