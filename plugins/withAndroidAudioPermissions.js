const {
  withAndroidManifest,
  AndroidConfig,
} = require("expo/config-plugins");
module.exports = function withAndroidAudioPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$["xmlns:tools"] =
      "http://schemas.android.com/tools";
    const application =
      AndroidConfig.Manifest.getMainApplicationOrThrow(
        config.modResults
      );
    const serviceName =
      "expo.modules.audio.service.AudioControlsService";
    application.service = (application.service || [])
      .filter(
        service =>
          service.$?.["android:name"] !== serviceName
      );
    application.service.push({
      $: {
        "android:name": serviceName,
        "tools:node": "remove",
      },
    });
    return config;
  });
};