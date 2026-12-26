const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('the bundled Metro palette is what the generator makes', async () => {
  const { materialScheme } = await import('../scripts/generate-colors.mjs');
  const schemes = JSON.parse(fs.readFileSync('src/theme/metroColors.json', 'utf8'));
  assert.deepEqual(schemes, { light: materialScheme(false), dark: materialScheme(true) });
});
