# Volante+ no Chrome (modo desenvolvedor)

O app completo de `web/` como extensão: abre em janela própria, com os arquivos
dentro do Chrome. Não depende do site nem de servidor. Exige Chrome 116+.

## Instalar

1. Extraia o `volante-plus-chrome-<versão>.zip` numa pasta fixa.
2. Abra `chrome://extensions` e ligue **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta extraída.
4. O app abre sozinho. Depois, use o ícone do Volante+ (fixe-o pelo menu de
   extensões).

Atualizar: troque o conteúdo da mesma pasta e clique em recarregar no cartão da
extensão. Os dados ficam no Chrome e são apagados se a extensão for removida.

## Gerar

```bash
cd web && npm ci && cd ..
node chrome-app/build.mjs    # chrome-app/dist e o .zip
node chrome-app/smoke.mjs    # carrega no Chromium do Playwright e confere
```

## Limites

- Não se atualiza sozinho. Sem internet, vale o histórico embutido na versão.
- Sem notificações com a janela fechada.
- Os textos de privacidade são os do programa de Windows, que citam também a
  busca de versões no GitHub; esta extensão não faz essa busca.
