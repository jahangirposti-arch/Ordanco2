const { withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Lets the native C++ libraries (Reanimated, Worklets…) build on Windows from a long project directory such
 * as "C:\Users\…\Documents\Folio FM". The ninja bundled with the SDK's CMake 3.22.1 does not handle paths over
 * 260 characters, and each object file path repeats the project path twice (staging folder + source path),
 * so the build failed with "ninja: error: mkdir(...): No such file or directory".
 *
 * On Windows the native modules build with CMake 3.31.6, whose ninja 1.12 supports long paths (it needs
 * LongPathsEnabled = 1; install it with `sdkmanager "cmake;3.31.6"` or Android Studio's SDK Manager). Each
 * module's CMake staging folder also moves from node_modules\<lib>\android\.cxx\RelWithDebInfo\<hash>\<abi>
 * to the short C:\vcx\<module> for extra margin. Other platforms keep the defaults.
 */
const cmakeVersion = '3.31.6';
const marker = '// velason: long-path native build';

module.exports = function withLongPathNativeBuild(config) {
  return withProjectBuildGradle(config, gradle => {
    const contents = gradle.modResults.contents;
    if (gradle.modResults.language !== 'groovy' || contents.includes(marker)) return gradle;
    // Registered before React Native's root plugin, which evaluates the subprojects early. The folder is set
    // as soon as each module applies the Android plugin, before its own android {} block is read.
    const block = `${marker}
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
  def velasonStaging = new File((System.getenv('SystemDrive') ?: 'C:') + '/vcx')
  subprojects { project ->
    ['com.android.library', 'com.android.application'].each { id ->
      project.plugins.withId(id) {
        project.android.externalNativeBuild.cmake.version = '${cmakeVersion}'
        project.android.externalNativeBuild.cmake.buildStagingDirectory = new File(velasonStaging, project.name)
      }
    }
  }
}

`;
    const anchor = contents.indexOf('apply plugin: "expo-root-project"');
    gradle.modResults.contents = anchor >= 0 ? contents.slice(0, anchor) + block + contents.slice(anchor) : contents + '\n' + block;
    return gradle;
  });
};
