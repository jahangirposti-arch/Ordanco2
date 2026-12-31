const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * The three buttons of Android go over the app, as the clock does. By itself the system puts a band under them, white or black as the
 * phone is and not as the theme of the app: src/components/SystemBars.js says whether they are light or dark.
 */
module.exports = function withOwnBars(config) {
  return withAndroidStyles(config, styles => {
    styles.modResults = AndroidConfig.Styles.assignStylesValue(styles.modResults, {
      add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'android:enforceNavigationBarContrast', value: 'false', targetApi: '29',
    });
    return styles;
  });
};
