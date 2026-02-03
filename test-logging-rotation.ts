/**
 * File Logging Rotation Test Script
 * Tests the logger's file rotation capabilities with realistic traffic patterns
 */

import {
  createConfiguredLogger,
  loadLoggingConfig,
  getLoggingConfigSummary,
} from "./src/utils/LoggingConfig";
import { LogLevel } from "./src/utils/Logger";
import * as fs from "fs";
import * as path from "path";
const { Logger } = require("./src/utils/Logger");

async function testFileLoggingRotation() {
  console.log("🧪 Starting File Logging Rotation Test\n");

  // Configure logging for testing (small file size to trigger rotation quickly)
  const testConfig = {
    level: LogLevel.INFO,
    enableConsole: true,
    enableFile: true,
    filePath: "./test-logs/test-rotation.log",
    maxFileSize: 1024, // 1KB files to trigger rotation quickly
    maxFiles: 3,
    enableCorrelation: true,
  };

  const logger = Logger.getInstance(testConfig);

  // Clear any existing test logs
  const testDir = path.dirname(testConfig.filePath!);
  if (fs.existsSync(testDir)) {
    const files = fs.readdirSync(testDir);
    files.forEach((file) => {
      if (file.startsWith("test-rotation")) {
        fs.unlinkSync(path.join(testDir, file));
      }
    });
  } else {
    fs.mkdirSync(testDir, { recursive: true });
  }

  console.log("📋 Configuration:", getLoggingConfigSummary());
  console.log("📁 Log file:", testConfig.filePath);
  console.log("📏 Max file size:", testConfig.maxFileSize, "bytes");
  console.log("📂 Max files:", testConfig.maxFiles);
  console.log("🔧 Test config being used:", testConfig);
  console.log();

  // Test 1: Basic logging functionality
  console.log("🔬 Test 1: Basic logging functionality");
  for (let i = 0; i < 10; i++) {
    logger.info(`Test message ${i + 1}`, {
      userId: `user_${i}`,
      roomId: `room_${i % 3}`,
      metadata: {
        test: true,
        iteration: i + 1,
        timestamp: Date.now(),
      },
    });
  }
  console.log("✅ Basic logging completed\n");

  const dir = path.dirname(testConfig.filePath!);
  console.log(`🔍 Checking directory: ${dir}`);
  console.log(`🔍 Directory exists: ${fs.existsSync(dir)}`);

  try {
    fs.writeFileSync(`${testConfig.filePath!}.manual`, "test manual write");
    console.log("✅ Manual file write successful");
    console.log(`🔍 Manual file exists: ${fs.existsSync(`${testConfig.filePath!}.manual`)}`);
  } catch (error) {
    console.log(`❌ Manual file write failed: ${error}`);
  }

  await new Promise((resolve) => setTimeout(resolve, 1000));

  const dirFiles = fs.readdirSync(dir);
  const dirLogFiles = dirFiles.filter((f) => f.includes("test-rotation"));
  console.log(`🔍 All files in directory: ${dirFiles.join(", ")}`);
  console.log(`🔍 Log files found: ${dirLogFiles.join(", ")}`);

  // Check if file was created
  if (fs.existsSync(testConfig.filePath!)) {
    const stats = fs.statSync(testConfig.filePath!);
    console.log(`📊 File size: ${stats.size} bytes`);
    console.log(
      `📄 File lines: ${fs.readFileSync(testConfig.filePath!, "utf8").split("\n").length - 1}\n`,
    );
  } else {
    console.log("❌ Log file was not created\n");
    return;
  }

  // Test 2: Fill file to trigger rotation
  console.log("🔬 Test 2: Filling file to trigger rotation");
  let rotationCount = 0;
  const maxIterations = 1000;

  for (let i = 0; i < maxIterations; i++) {
    logger.info(`Rotation test message ${i + 1}`, {
      userId: `rot_user_${i}`,
      roomId: `rot_room_${i % 5}`,
      metadata: {
        rotationTest: true,
        iteration: i + 1,
        dataSize: Math.floor(Math.random() * 100), // Random data size
      },
    });

    // Check if rotation occurred
    const files = fs.readdirSync(testDir);
    const logFiles = files.filter((f) => f.startsWith("test-rotation"));
    if (logFiles.length > testConfig.maxFiles) {
      rotationCount++;
      console.log(`🔄 Rotation detected! File count: ${logFiles.length}`);
    }

    // Stop if we've filled enough or reached reasonable limit
    if (i > 100 && rotationCount > 0) break;
  }

  console.log("✅ Rotation test completed\n");

  // Test 3: Verify rotated files
  console.log("🔬 Test 3: Verifying rotated files");
  const files = fs.readdirSync(testDir);
  const logFiles = files.filter((f) => f.startsWith("test-rotation"));

  console.log(`📁 Total log files: ${logFiles.length}`);
  logFiles.forEach((file) => {
    const filePath = path.join(testDir, file);
    const stats = fs.statSync(filePath);
    console.log(
      `  - ${file}: ${stats.size} bytes, ${fs.readFileSync(filePath, "utf8").split("\n").length - 1} lines`,
    );
  });

  // Test 4: Log rotation cleanup
  console.log("\n🔬 Test 4: Verifying cleanup behavior");
  const filesAfterCleanup = fs.readdirSync(testDir);
  const logFilesAfterCleanup = filesAfterCleanup.filter((f) => f.startsWith("test-rotation"));

  console.log(`📁 Files after cleanup: ${logFilesAfterCleanup.length}`);

  // Should not exceed maxFiles + 1 (original + max rotated)
  if (logFilesAfterCleanup.length <= testConfig.maxFiles + 1) {
    console.log("✅ Rotation cleanup working correctly");
  } else {
    console.log("❌ Rotation cleanup may have issues");
  }

  // Test 5: Performance test
  console.log("\n🔬 Test 5: Performance test");
  const startTime = Date.now();
  const performanceTestMessages = 100;

  for (let i = 0; i < performanceTestMessages; i++) {
    logger.info(`Performance test message ${i + 1}`, {
      userId: `perf_user_${i}`,
      roomId: `perf_room_${i % 2}`,
      metadata: {
        performanceTest: true,
        iteration: i + 1,
      },
    });
  }

  const endTime = Date.now();
  const duration = endTime - startTime;
  const avgTimePerMessage = duration / performanceTestMessages;

  console.log(`⏱️  Time for ${performanceTestMessages} messages: ${duration}ms`);
  console.log(`⚡ Average time per message: ${avgTimePerMessage.toFixed(2)}ms`);
  console.log(
    `📈 Messages per second: ${(performanceTestMessages / (duration / 1000)).toFixed(2)}`,
  );

  // Test 6: Error logging with stack traces
  console.log("\n🔬 Test 6: Error logging with stack traces");
  try {
    throw new Error("Test error for logging");
  } catch (error) {
    logger.error("Test error occurred", error, {
      userId: "error_test_user",
      roomId: "error_test_room",
      metadata: {
        testType: "errorLogging",
        shouldHaveStack: true,
      },
    });
  }

  // Test 7: Correlation ID chaining
  console.log("\n🔬 Test 7: Correlation ID chaining");
  const correlationId = logger.generateCorrelationId();
  logger.setCorrelationId(correlationId);

  for (let i = 0; i < 5; i++) {
    logger.info(`Correlated message ${i + 1}`, {
      userId: `corr_user_${i}`,
      roomId: `corr_room_${i}`,
      metadata: {
        correlationTest: true,
        sequence: i + 1,
      },
    });
  }

  // Test 8: Different log levels
  console.log("\n🔬 Test 8: Different log levels");
  logger.debug("This is a debug message");
  logger.info("This is an info message");
  logger.warn("This is a warning message");
  logger.error("This is an error message");

  // Cleanup
  console.log("\n🧹 Cleaning up test files...");
  const allFiles = fs.readdirSync(testDir);
  allFiles.forEach((file) => {
    if (file.startsWith("test-rotation")) {
      fs.unlinkSync(path.join(testDir, file));
    }
  });

  if (fs.existsSync(testDir)) {
    fs.rmdirSync(testDir);
  }

  console.log("✅ File logging rotation test completed successfully!");
  console.log("\n📊 Test Summary:");
  console.log(`- Rotation count: ${rotationCount}`);
  console.log(`- Performance: ${avgTimePerMessage.toFixed(2)}ms per message`);
  console.log(
    `- Max files maintained: ${logFilesAfterCleanup.length <= testConfig.maxFiles + 1 ? "✅" : "❌"}`,
  );
}

// Run the test
if (require.main === module) {
  testFileLoggingRotation().catch(console.error);
}

export { testFileLoggingRotation };
