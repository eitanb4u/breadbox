// Expo config plugin: signs release builds with the Breadbox upload key when
// these environment variables are set (GitHub Actions sets them from secrets):
//   BREADBOX_KEYSTORE_PATH, BREADBOX_KEYSTORE_PASSWORD, BREADBOX_KEY_ALIAS, BREADBOX_KEY_PASSWORD
// Without them (local builds) release builds keep using the debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// breadbox-release-signing';

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (gradle.includes(MARKER)) return cfg;

    const releaseConfig = `
        ${MARKER}
        release {
            if (System.getenv('BREADBOX_KEYSTORE_PATH')) {
                storeFile file(System.getenv('BREADBOX_KEYSTORE_PATH'))
                storePassword System.getenv('BREADBOX_KEYSTORE_PASSWORD')
                keyAlias System.getenv('BREADBOX_KEY_ALIAS')
                keyPassword System.getenv('BREADBOX_KEY_PASSWORD')
            }
        }`;

    const before = gradle;
    gradle = gradle.replace(/signingConfigs\s*\{\s*\n(\s*)debug\s*\{/, (m) => m.replace(/signingConfigs\s*\{/, `signingConfigs {${releaseConfig}`));
    gradle = gradle.replace(
      /(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/,
      `$1signingConfig System.getenv('BREADBOX_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug`,
    );
    if (gradle === before || !gradle.includes('signingConfigs.release')) {
      throw new Error('withReleaseSigning: could not find the signing config in android/app/build.gradle');
    }
    cfg.modResults.contents = gradle;
    return cfg;
  });
};
