/**
 * Traduz o caminho pedido pela página no arquivo dentro da extensão. O Chrome
 * reserva nomes começados em "_", então o build os grava com "x" na frente; e
 * `/placar` é o arquivo `placar.html`, como no export do Next.
 */
function fileFor(pathname) {
  const parts = pathname.split('/').filter(Boolean).map((part) => (part.startsWith('_') ? `x${part}` : part));
  if (parts.length === 0) return '/index.html';
  const last = parts[parts.length - 1];
  if (!last.includes('.')) parts[parts.length - 1] = `${last}.html`;
  return `/${parts.join('/')}`;
}
