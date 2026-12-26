const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const code = ts.transpileModule(fs.readFileSync('src/utils/format.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const format = {};
vm.runInNewContext(code, { exports: format });

test("BMRCL's own station names pass through unchanged", () => {
  const { stations } = JSON.parse(fs.readFileSync('src/data/networkMap.json', 'utf8'));
  for (const { name } of stations) assert.equal(format.stationName(name), name);
});

test('names in capitals are title-cased, initialisms are not', () => {
  assert.equal(format.stationName('WHITEFIELD'), 'Whitefield');
  assert.equal(format.stationName('BTM LAYOUT'), 'BTM Layout');
});
