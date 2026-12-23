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

## O que falta para distribuir

- Assinatura de código: sem ela o Windows avisa "editor desconhecido".
- Atualização automática: cada versão nova exige baixar o instalador de novo.
- Política de privacidade: o texto fala do site, não do programa instalado.
- Notificações do próximo concurso com o programa fechado não existem.
