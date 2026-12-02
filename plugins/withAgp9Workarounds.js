const { withGradleProperties } = require('@expo/config-plugins');

/**
 * Android Gradle Plugin 9 auto-applies its own Kotlin plugin, which collides
 * with the `org.jetbrains.kotlin.android` that the generated app/build.gradle
 * applies by hand ("Cannot add extension with name 'kotlin'").
 *
 * `builtInKotlin=false` opts out of that, but on its own it leaves AGP building
 * the new DSL while the legacy variant API is still in use, which fails with
 * `ApplicationExtensionImpl cannot be cast to BaseExtension` — so both flags
 * have to move together.
 *
 * These live here rather than in android/gradle.properties because that file is
 * generated: a prebuild would drop hand edits and break the build again.
 */
const PROPERTIES = {
  'android.builtInKotlin': 'false',
  'android.newDsl': 'false',
};

module.exports = function withAgp9Workarounds(config) {
  return withGradleProperties(config, (config) => {
    for (const [key, value] of Object.entries(PROPERTIES)) {
      const existing = config.modResults.find(
        (item) => item.type === 'property' && item.key === key,
      );
      if (existing) existing.value = value;
      else config.modResults.push({ type: 'property', key, value });
    }
    return config;
  });
};
