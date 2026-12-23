const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { resolveFile } = require('../resolve');

const root = path.resolve('site');

test('rotas viram arquivos .html', () => {
  assert.equal(resolveFile(root, '/'), path.join(root, 'index.html'));
  assert.equal(resolveFile(root, '/placar'), path.join(root, 'placar.html'));
  assert.equal(resolveFile(root, '/placar/'), path.join(root, 'placar.html'));
});

test('arquivos com extensão são servidos como pedidos', () => {
  assert.equal(resolveFile(root, '/_next/static/a.js'), path.join(root, '_next', 'static', 'a.js'));
});

test('recusa caminho fora da pasta do site', () => {
  assert.equal(resolveFile(root, '/..%2F..%2Fsegredo.txt'), null);
  assert.equal(resolveFile(root, '/%E0%A4%A'), null);
});
