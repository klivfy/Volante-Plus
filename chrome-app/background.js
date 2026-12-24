importScripts('routes.js');

const appUrl = chrome.runtime.getURL('index.html');
const origin = chrome.runtime.getURL('');

// Recarregar `/placar` ou navegar entre telas pede caminhos que não são nomes
// de arquivo; aqui eles viram o arquivo certo do pacote.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.href.startsWith(origin)) return;
  const file = fileFor(url.pathname);
  if (file !== url.pathname) event.respondWith(fetch(file + url.search));
});

// Uma janela só: se já houver uma aberta, o ícone a traz para a frente.
async function openApp() {
  const [open] = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  if (open) {
    await chrome.windows.update(open.windowId, { focused: true });
    return;
  }
  await chrome.windows.create({ url: appUrl, type: 'popup', width: 1100, height: 820 });
}

chrome.action.onClicked.addListener(openApp);
chrome.runtime.onInstalled.addListener(openApp);
