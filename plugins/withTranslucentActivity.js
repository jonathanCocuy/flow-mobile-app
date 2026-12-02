const { withAndroidStyles } = require('@expo/config-plugins');

/**
 * Makes the Android window translucent so transparent React Native screens
 * (the Quick Action quick-add sheet) show the launcher behind them.
 *
 * `windowIsTranslucent` alone is not enough: without clearing
 * `windowBackground`, AppTheme inherits the opaque `?android:colorBackground`
 * from Theme.AppCompat.DayNight and the sheet renders over white.
 *
 * Because the window no longer paints anything, the root Stack sets an opaque
 * `contentStyle` for every screen and only quick-add opts back out.
 */
const ITEMS = {
  'android:windowIsTranslucent': 'true',
  'android:windowBackground': '@android:color/transparent',
};

module.exports = function withTranslucentActivity(config) {
  return withAndroidStyles(config, (config) => {
    const styles = config.modResults.resources?.style;
    const appTheme =
      Array.isArray(styles) && styles.find((s) => s.$?.name === 'AppTheme');

    // Fail loudly: a silent no-op here is what made the sheet render on a
    // white background instead of the launcher.
    if (!appTheme) {
      throw new Error(
        'withTranslucentActivity: no <style name="AppTheme"> in styles.xml. ' +
          'Expo may have renamed the main theme — update this plugin.',
      );
    }

    if (!Array.isArray(appTheme.item)) appTheme.item = [];

    for (const [name, value] of Object.entries(ITEMS)) {
      const existing = appTheme.item.find((i) => i.$?.name === name);
      if (existing) existing._ = value;
      else appTheme.item.push({ $: { name }, _: value });
    }

    return config;
  });
};
