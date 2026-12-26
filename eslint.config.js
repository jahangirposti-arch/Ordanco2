const { defineConfig, globalIgnores } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

// The agent skills bring scripts of their own, which are not part of the app, and desktop/build is the app once packed.
module.exports = defineConfig([
  globalIgnores(['.claude/**', 'desktop/build/**']),
  expo,
  // What runs in Electron and in Node, not in the app.
  { files: ['desktop/*.{mjs,cjs}', 'desktop/main/**/*.js'], languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } },
    // Electron is installed apart, in desktop/, and only where the version for Windows is made: not on GitHub, where the IPA is.
    rules: { 'import/no-unresolved': ['error', { ignore: ['^electron$'] }] } },
]);
