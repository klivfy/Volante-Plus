# Volante+ para Windows (versão web empacotada)

Protótipo. Empacota o site de `web/` num programa instalável (Electron), com as
mesmas telas e o mesmo motor. Não usa servidor: os arquivos vão dentro do
instalador e o histórico fica no IndexedDB do próprio programa.

Sem internet, funcionam as telas e o histórico embutido na versão. Com
internet, o programa busca concursos novos e o próximo sorteio nas mesmas
fontes do site.

## Placa de vídeo

O teste contra o acaso (Análise Avançada) usa o processador e, quando há uma
placa de vídeo com WebGPU, também ela. Sem adaptador, com adaptador só por
software, ou se a placa falhar, demorar demais ou devolver um número diferente
do processador, o cálculo segue só no processador, com os mesmos resultados por
repetição. A quantidade de repetições segue a velocidade do computador, para
terminar em cerca de um minuto. Detalhes em
[`docs/calculo-gpu.md`](../docs/calculo-gpu.md).

## Backtesting completo

No programa do Windows, "Executar backtest" roda os seis testes da Análise
Avançada na modalidade, na data de corte e na quantidade de jogos escolhidas, e
mostra uma conclusão única que desconta a quantidade de testes. A regra está em
[`docs/estudos/resultado-unico/protocolo.md`](../docs/estudos/resultado-unico/protocolo.md).
Depois, o Volante abre com a mesma modalidade, quantidade de jogos e modo dos
trevos. O resultado descreve o passado e não muda os pesos dos jogos.

## O que influi nos jogos

No programa do Windows, só o que foi medido influi na geração. Os dados do
backtesting não entram nos jogos, e a popularidade das dezenas só é usada na
Mega-Sena e na Quina, onde foi medida. O site segue com as regras anteriores
(`web/src/config/generation.ts`).

Na Mega-Sena e na Quina, cada geração compara 5.000 lotes de mesma chance (500 para 2
jogos) e fica com o menos disputado. O site compara 200. Motivo da quantidade em
`docs/estudos/lotes-comparados/`.

## Gerar no Windows

Precisa de Node.js 22.

```bash
cd web && npm ci && cd ../windows-web && npm ci
npm test
npm run build:web
npm run dist       # dist/VolantePlus-Web-<versão>-setup.exe
```

`npm start` abre sem instalar. `node smoke.mjs "dist/win-unpacked/Volante+.exe"`
abre o programa sem internet e confere telas, histórico, persistência e o
WebGPU (registra o adaptador; a falta dele não reprova).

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
