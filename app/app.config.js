const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

/**
 * Release build settings for Android. Everything else is in app.json; EAS
 * keeps the versionCode.
 */
module.exports = ({ config }) =>
  withGradleProperties(
    {
      ...config,
      plugins: [
        ...config.plugins,
        [
          'expo-build-properties',
          {
            android: {
              // Phones only. x86 and x86_64 are for emulators and a few Chromebooks.
              buildArchs: ['armeabi-v7a', 'arm64-v8a'],
              enableMinifyInReleaseBuilds: true,
              enableShrinkResourcesInReleaseBuilds: true,
              // Hermes maps the bundle straight from the APK, so it stays uncompressed.
              enableBundleCompression: false,
              // Compress native libraries: people download this APK directly.
              useLegacyPackaging: true,
              // expo-sqlite's native code calls this constructor by name.
              extraProguardRules:
                '-keepclassmembers class expo.modules.sqlite.InvalidConvertibleException { public <init>(java.lang.String); }',
            },
          },
        ],
      ],
    },
    (mod) => {
      // Nothing in the app shows a GIF.
      AndroidConfig.BuildProperties.updateAndroidBuildProperty(mod.modResults, 'expo.gif.enabled', 'false');
      return mod;
    },
  );
