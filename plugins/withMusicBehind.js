const { withMainActivity } = require('expo/config-plugins');

const original = /override fun invokeDefaultOnBackPressed\(\) \{[\s\S]*?\n {2}\}/;
const replacement = `override fun invokeDefaultOnBackPressed() {
      // Ondarco: with nowhere left to go back to, the app goes behind and its music goes on. Android only does this by itself
      // when the app was opened from its icon: from a notification or a link it closed the app, and the music with it.
      if (!moveTaskToBack(false)) super.invokeDefaultOnBackPressed()
  }`;

/** "Back" on the first page leaves the music playing, however the app was opened. */
module.exports = function withMusicBehind(config) {
  return withMainActivity(config, activity => {
    const { contents } = activity.modResults;
    if (contents.includes(replacement)) return activity;
    if (!original.test(contents)) throw new Error('withMusicBehind: MainActivity no longer has the method it changes.');
    activity.modResults.contents = contents.replace(original, () => replacement);
    return activity;
  });
};
