const test = require('node:test');
const assert = require('node:assert');

test('versão do programa é a mesma do site', () => {
  assert.strictEqual(require('../package.json').version, require('../../web/package.json').version);
});
