const { withMainActivity } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

/**
 * AppTheme's window is translucent (see withTranslucentActivity) so the
 * quick-add shortcut can show the launcher behind its sheet. But that same
 * translucency applies to every cold start, including a normal tap on the
 * app icon — for a moment, before expo-splash-screen's own drawable paints,
 * Android shows through the translucent window to black instead of the
 * splash's background.
 *
 * expo-quick-actions tags a shortcut launch's intent with a distinguishing
 * action (see its ExpoQuickActionsModule.kt), readable natively before any
 * JS runs. For every other launch, force the window's background to the
 * splash's own color right away so there's no gap; a quick-add launch is
 * left alone so the launcher still shows through.
 */
const SPLASH_BACKGROUND = '#09090b';
const QUICK_ACTION_INTENT_ACTION = 'expo.modules.quickactions.SHORTCUT';

const SNIPPET = `    // Normal launch: paint the window opaque immediately, matching the
    // splash background, so a translucent AppTheme (needed for quick-add)
    // doesn't show through to black before the splash screen draws.
    if (intent?.action != "${QUICK_ACTION_INTENT_ACTION}") {
      window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.parseColor("${SPLASH_BACKGROUND}")))
    }`;

module.exports = function withOpaqueColdStartWindow(config) {
  return withMainActivity(config, (config) => {
    const { contents, didMerge } = mergeContents({
      src: config.modResults.contents,
      newSrc: SNIPPET,
      tag: 'opaque-cold-start-window',
      anchor: /super\.onCreate\(null\)/,
      offset: 0,
      comment: '    //',
    });

    if (!didMerge) {
      throw new Error(
        'withOpaqueColdStartWindow: no "super.onCreate(null)" line found in MainActivity. ' +
          'Expo may have changed the generated activity template — update this plugin.',
      );
    }

    config.modResults.contents = contents;
    return config;
  });
};
