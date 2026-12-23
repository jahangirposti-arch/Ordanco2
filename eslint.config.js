const { defineConfig, globalIgnores } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

// The agent skills bring scripts of their own, which are not part of the app.
module.exports = defineConfig([globalIgnores(['.claude/**']), expo]);
