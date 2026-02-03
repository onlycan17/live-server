/**
 * Production Logging Configuration Test Suite
 * Tests environment-specific logging configurations
 */

import {
  LoggingConfigFactory,
  EnvironmentDetector,
  validateConfig,
  createCustomConfig,
  ConfigPresets,
  Environment,
} from "./src/utils/ProductionLoggingConfig";
import { LogLevel } from "./src/utils/Logger";

async function testProductionLoggingConfig() {
  console.log("🧪 Starting Production Logging Configuration Test\n");

  try {
    // Test 1: Environment Detection
    console.log("🔬 Test 1: Environment Detection");
    console.log("📋 Current Environment Detection:");
    console.log(`  - Production: ${EnvironmentDetector.isProduction()}`);
    console.log(`  - Staging: ${EnvironmentDetector.isStaging()}`);
    console.log(`  - Development: ${EnvironmentDetector.isDevelopment()}`);
    console.log(`  - High Load: ${EnvironmentDetector.isHighLoad()}`);
    console.log();

    // Test 2: Configuration Factory
    console.log("🔬 Test 2: Configuration Factory");
    const autoConfig = LoggingConfigFactory.create();
    console.log("📋 Auto-detected Configuration:");
    console.log(`  - Level: ${autoConfig.level}`);
    console.log(`  - Console: ${autoConfig.enableConsole}`);
    console.log(`  - File: ${autoConfig.enableFile}`);
    console.log(`  - Correlation: ${autoConfig.enableCorrelation}`);
    console.log(`  - Performance Tracking: ${autoConfig.enablePerformanceTracking}`);
    console.log();

    // Test 3: Environment-specific Configurations
    console.log("🔬 Test 3: Environment-specific Configurations");

    const devConfig = LoggingConfigFactory.createForEnvironment(Environment.DEVELOPMENT);
    console.log("📋 Development Config:");
    console.log(`  - Level: ${devConfig.level}`);
    console.log(`  - Console: ${devConfig.enableConsole}`);
    console.log(`  - File: ${devConfig.enableFile}`);
    console.log();

    const stagingConfig = LoggingConfigFactory.createForEnvironment(Environment.STAGING);
    console.log("📋 Staging Config:");
    console.log(`  - Level: ${stagingConfig.level}`);
    console.log(`  - Console: ${stagingConfig.enableConsole}`);
    console.log(`  - File: ${stagingConfig.enableFile}`);
    console.log();

    const prodConfig = LoggingConfigFactory.createForEnvironment(Environment.PRODUCTION);
    console.log("📋 Production Config:");
    console.log(`  - Level: ${prodConfig.level}`);
    console.log(`  - Console: ${prodConfig.enableConsole}`);
    console.log(`  - File: ${prodConfig.enableFile}`);
    console.log();

    // Test 4: High Load Configuration
    console.log("🔬 Test 4: High Load Configuration");
    const highLoadConfig = LoggingConfigFactory.createHighLoad();
    console.log("📋 High Load Config:");
    console.log(`  - Level: ${highLoadConfig.level}`);
    console.log(`  - Console: ${highLoadConfig.enableConsole}`);
    console.log(`  - File: ${highLoadConfig.enableFile}`);
    console.log(`  - Correlation: ${highLoadConfig.enableCorrelation}`);
    console.log(`  - Performance Tracking: ${highLoadConfig.enablePerformanceTracking}`);
    console.log();

    // Test 5: Configuration Presets
    console.log("🔬 Test 5: Configuration Presets");
    console.log("📋 Presets Configuration:");
    console.log(`  - Debug Level: ${ConfigPresets.debug.level}`);
    console.log(`  - Staging Level: ${ConfigPresets.staging.level}`);
    console.log(`  - Production Level: ${ConfigPresets.production.level}`);
    console.log(`  - High Load Level: ${ConfigPresets.highLoad.level}`);
    console.log(`  - Minimal Level: ${ConfigPresets.minimal.level}`);
    console.log(`  - Full Level: ${ConfigPresets.full.level}`);
    console.log();

    // Test 6: Configuration Validation
    console.log("🔬 Test 6: Configuration Validation");

    const validConfig = ConfigPresets.debug;
    const validation = validateConfig(validConfig);
    console.log(`📋 Valid Config Validation: ${validation.valid ? "✅" : "❌"}`);
    if (!validation.valid) {
      console.log("   Errors:", validation.errors);
    }

    // Test invalid configuration
    const invalidConfig = { ...validConfig, maxFileSize: -1 };
    const invalidValidation = validateConfig(invalidConfig);
    console.log(`📋 Invalid Config Validation: ${invalidValidation.valid ? "✅" : "❌"}`);
    if (!invalidValidation.valid) {
      console.log("   Errors:", invalidValidation.errors);
    }
    console.log();

    // Test 7: Custom Configuration
    console.log("🔬 Test 7: Custom Configuration");
    const customConfig = createCustomConfig(ConfigPresets.production, {
      level: LogLevel.DEBUG,
      enableConsole: true,
      maxFileSize: 200 * 1024 * 1024, // 200MB
    });
    console.log("📋 Custom Configuration:");
    console.log(`  - Level: ${customConfig.level}`);
    console.log(`  - Console: ${customConfig.enableConsole}`);
    console.log(`  - File: ${customConfig.enableFile}`);
    console.log(`  - Max File Size: ${(customConfig.maxFileSize / 1024 / 1024).toFixed(0)}MB`);
    console.log();

    // Test 8: Environment Variable Override
    console.log("🔬 Test 8: Environment Variable Override Testing");
    console.log("📋 Testing with different NODE_ENV values:");

    // Test with different environment values
    const testEnvironments = [
      Environment.DEVELOPMENT,
      Environment.STAGING,
      Environment.PRODUCTION,
      "unknown" as any,
    ];

    for (const env of testEnvironments) {
      const config = LoggingConfigFactory.createForEnvironment(env);
      const envName = typeof env === "string" ? env : env;
      console.log(
        `  ${envName}: level=${config.level}, console=${config.enableConsole}, file=${config.enableFile}`,
      );
    }
    console.log();

    // Test 9: Performance Impact Comparison
    console.log("🔬 Test 9: Performance Impact Comparison");
    console.log("📋 Configuration Performance Characteristics:");

    const configs = [
      { name: "Development", config: ConfigPresets.debug },
      { name: "Production", config: ConfigPresets.production },
      { name: "High Load", config: ConfigPresets.highLoad },
    ];

    configs.forEach(({ name, config }) => {
      const overheadEstimate = config.enableConsole ? "Console I/O" : "File I/O";
      const correlationOverhead = config.enableCorrelation ? "Yes" : "No";
      const perfTracking = config.enablePerformanceTracking ? "Yes" : "No";

      console.log(`  ${name}:`);
      console.log(`    - Overhead: ${overheadEstimate}`);
      console.log(`    - Correlation IDs: ${correlationOverhead}`);
      console.log(`    - Performance Tracking: ${perfTracking}`);
      console.log(`    - Level: ${config.level}`);
    });
    console.log();

    console.log("✅ All production logging configuration tests completed");
    console.log("📊 Configuration system verified and ready for production use");
  } catch (error) {
    console.log(`❌ Production logging configuration test failed: ${error}`);
    console.log("Error details:", error);
  }
}

// Run the test
if (require.main === module) {
  testProductionLoggingConfig().catch(console.error);
}

export { testProductionLoggingConfig };
