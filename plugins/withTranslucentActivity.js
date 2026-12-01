const { withAndroidStyles } = require('@expo/config-plugins');

/**
 * Makes the Android MainActivity window translucent so that transparent
 * React Native screens (e.g. the Quick Action quick-add screen) show the
 * launcher / previous content behind them instead of a white/black background.
 *
 * Every screen that should be opaque must set its own backgroundColor.
 * SplashView, (tabs), and (auth) all do this already.
 */
module.exports = function withTranslucentActivity(config) {
  return withAndroidStyles(config, (config) => {
    const styles = config.modResults.resources?.style;
    if (!Array.isArray(styles) || !styles.length) return config;

    // Expo generates a primary app theme (AppTheme, Theme.App, etc.).
    // Find it heuristically — it is the first style that is not a Dialog
    // or SplashScreen sub-theme and whose parent lives in AppCompat.
    const appTheme = styles.find(
      (s) =>
        s.$?.name &&
        !s.$?.name.includes('SplashScreen') &&
        !s.$?.name.includes('Dialog') &&
        !s.$?.name.includes('Translucent') &&
        (s.$?.parent?.includes('AppCompat') ||
          s.$?.parent?.includes('Theme.App') ||
          styles.indexOf(s) === 0),
    );

    if (appTheme) {
      if (!Array.isArray(appTheme.item)) appTheme.item = [];
      const alreadySet = appTheme.item.some(
        (i) => i.$?.name === 'android:windowIsTranslucent',
      );
      if (!alreadySet) {
        appTheme.item.push({
          $: { name: 'android:windowIsTranslucent' },
          _: 'true',
        });
      }
    }

    return config;
  });
};
