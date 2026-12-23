const path = require('node:path');

/**
 * Traduz o caminho pedido pela página num arquivo do export estático do
 * Next: `/` é `index.html`, `/placar` é `placar.html`. Devolve `null` para
 * caminho que sai da pasta do site ou que não dá para decodificar.
 */
function resolveFile(root, pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  relative = relative.replace(/^\/+|\/+$/g, '');
  if (relative === '') relative = 'index';
  if (path.extname(relative) === '') relative += '.html';
  const file = path.resolve(root, relative);
  return file.startsWith(path.resolve(root) + path.sep) ? file : null;
}

module.exports = { resolveFile };
