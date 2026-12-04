const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const { withNativeWind } = require("nativewind/metro");
const { validateEnvironment } = require("./scripts/check-env.cjs");

validateEnvironment(process.env);

const config = getSentryExpoConfig(__dirname);

module.exports = withNativeWind(config, { input: "./src/app/global.css" });
