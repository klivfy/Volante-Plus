# Volante+ para Windows (versão web empacotada)

Protótipo. Empacota o site de `web/` num programa instalável (Electron), com as
mesmas telas e o mesmo motor. Não usa servidor: os arquivos vão dentro do
instalador e o histórico fica no IndexedDB do próprio programa.

Sem internet, funcionam as telas e o histórico embutido na versão. Com
internet, o programa busca concursos novos e o próximo sorteio nas mesmas
fontes do site.

## Gerar no Windows

Precisa de Node.js 22.

```bash
cd web && npm ci && cd ../windows-web && npm ci
npm test
npm run build:web
npm run dist       # dist/VolantePlus-Web-<versão>-setup.exe
```

`npm start` abre sem instalar. `node smoke.mjs "dist/win-unpacked/Volante+.exe"`
abre o programa sem internet e confere telas, histórico e persistência.

## Publicar uma versão

1. Suba a versão em `web/package.json` e `windows-web/package.json`.
2. Crie a tag `v<versão>-windows` na `main`. O CI gera uma release em rascunho.
3. Revise e publique a release no GitHub, como versão mais recente (não
   "pre-release").

O programa instalado consulta a release mais recente do repositório ao abrir,
baixa a versão nova e a instala quando é fechado. Se outra release (Android,
por exemplo) for marcada como a mais recente, ele não encontra atualização.

Sem assinatura de código, a atualização confia no que estiver publicado no
repositório: quem puder publicar uma release chega a todos os computadores.

## O que ainda falta

- Assinatura de código (exige certificado): sem ela o Windows avisa "editor
  desconhecido".
- Notificações do próximo concurso com o programa fechado.
