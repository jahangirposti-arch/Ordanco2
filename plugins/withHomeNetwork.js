const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Lets the app speak to Ondarco for Windows inside the network at home (src/sync), where a computer has no certificate that
 * Android would take. What the two say goes encrypted with a key of their own. iPhone allows it by itself for the
 * addresses of the local network only (NSAllowsLocalNetworking).
 */
module.exports = function withHomeNetwork(config) {
  return withAndroidManifest(config, manifest => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(manifest.modResults).$['android:usesCleartextTraffic'] = 'true';
    return manifest;
  });
};
