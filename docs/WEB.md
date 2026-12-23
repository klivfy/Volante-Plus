# Volante+ Web

Versão web do Volante+ (`web/`): Next.js 16 (App Router, Turbopack), TypeScript,
Material Design 3 via MUI. Mesma proposta do app Android — gerar jogos e rodar
backtesting contra o histórico oficial da Caixa — só que rodando inteiramente
no navegador, sem backend próprio.

## Arquitetura

```
web/
├── src/
│   ├── app/                # Rotas (App Router)
│   │   ├── page.tsx        # Volante — geração de jogos
│   │   ├── backtesting/    # Backtesting
│   │   ├── analise-avancada/ # Poder, fairness, walk-forward, benchmark, wheeling, EV/Kelly
│   │   ├── placar/          # Previsões registradas x resultados (engine/evidence/scoreboard.ts)
│   │   └── sobre/          # Sobre
│   ├── engine/              # Motor de análise/geração — TypeScript puro,
│   │                        # sem import de UI/Node. Roda em navegador ou
│   │                        # Service Worker.
│   │   ├── hypergeometric.ts    # Distribuição hipergeométrica, baseline teórico
│   │   ├── backtestAnalyzer.ts  # Ranking de dezenas por desempenho histórico
│   │   ├── gameGenerator.ts     # Geração de jogos ponderada por tier
│   │   ├── backtestEngine.ts    # Simulação treino/validação com o gerador de produção
│   │   ├── prizeRules.ts        # Faixas de premiação e preços por loteria
│   │   ├── closureDesigner.ts   # Fechamento por cobertura combinatória C(v,k,t)
│   │   ├── walkForwardMulti.ts  # Walk-forward multi-corte (aritmética UTC)
│   │   └── random.ts            # RandomSource (crypto.getRandomValues + fallback)
│   ├── services/
│   │   ├── caixaApi.ts      # Busca do próximo concurso (API pública de terceiros)
│   │   ├── drawSources.ts   # Fontes de histórico com fallback entre elas
│   │   ├── historySync.ts   # Preenche lacunas 1..último (dirigido por diff)
│   │   ├── syncService.ts   # Orquestra a sincronização (abertura/aba/30 min)
│   │   ├── db.ts            # Persistência local (Dexie/IndexedDB)
│   │   └── pushService.ts   # Opt-in e inscrição de push
│   ├── hooks/               # useNextDraw, usePerformanceCache, useBacktestWorker…
│   ├── components/          # NextDrawCard, BottomNav, EvidencePanel, …
│   │   └── tactile-ui/      # Primitivas táteis usadas nas telas do app (tokens em lib/motion-tokens.ts)
│   ├── workers/             # Web Workers: backtesting e cálculos da Análise Avançada (advanced.worker.ts)
│   ├── worker/index.ts      # Handlers de push/notificationclick/periodicsync do SW
│   ├── types/domain.ts      # Tipos e enums compartilhados
│   └── theme.ts             # Temas MD3 claro/escuro por loteria
├── e2e/                     # Testes end-to-end (Playwright)
├── locales/pt-BR/           # Textos da UI (pt-BR único)
└── public/manifest.json     # Manifest do PWA
```

O motor (`engine/`) é o mesmo algoritmo do Android (`BacktestAnalyzer.kt`,
`GameGenerator.kt`, `BacktestEngine.kt`), reescrito em TypeScript preservando
os pesos e fórmulas — não é uma reinterpretação. Por ser puro (sem `window`,
sem Node), o mesmo código serve tanto a UI quanto o service worker.

### Fluxo de dados

1. **Nasce completo.** O histórico REAL de cada modalidade vem embutido no
   build (`src/data/history/`, do concurso 1 até a geração do seed — ver
   [historico.md](./historico.md)). O "seed offline" sintético (50 concursos
   inventados por PRNG) foi aposentado e sobrevive só como fixture de
   auditoria em `src/data/syntheticFixture/`.
2. **Fica no último.** Ao abrir o app, ao voltar à aba e a cada 30 min com o
   app aberto, `syncService`/`historySync` descobrem o último concurso
   realizado e baixam **só o que falta** (uma fonte cai, a próxima assume).
   No PWA, `periodicsync` repete em segundo plano a cada 6 h.
3. `caixaApi.fetchNextDraw()` busca o próximo concurso numa API pública de
   terceiros (não o serviço oficial da Caixa — ver [Variáveis de
   ambiente](#variáveis-de-ambiente)). Falha de rede/parsing devolve `null`,
   nunca lança — a UI trata isso como "indisponível", não como erro.
4. `db.ts` (Dexie) guarda o histórico e o desempenho calculado por dezena
   (`performances`) no IndexedDB do navegador. `analyzeBacktest()`/
   `analyzeTrevoBacktest()` transformam o histórico em `NumberPerformance[]`
   (peso 0–1 e tier top/mid/low por dezena), direto ou via Web Worker.
5. Na home, jogos avulsos passam por `suggestCoveredBatch()` (cobertura a
   orçamento fixo; pesos históricos só com evidência 60 em concursos novos e
   conferidos, ver `engine/evidence/` e
   [protocolo](./estudos/previsibilidade-v2/protocolo-trava.md)). O
   lote não reutiliza dezenas: se cabem M < N jogos, a UI e o texto
   exportado declaram M de N (`maxDistinctGames`). O modo Fechamento usa
   `generateClosure()` com garantia combinatória condicional ao pool.
   Copiar/compartilhar anexa rodapé de framing via `exportFraming.ts`
   (sem alegação preditiva — spec `004-suggestion-export-integrity`).
   A cobertura só entra nesse texto se `exportCorroboration.ts` confirmar
   estrutura, função geradora e re-rotulagem do lote concreto.
   A tela de Backtesting mede o mesmo gerador de produção (`BACKTEST_TIERS`)
   e declara isso no relatório; `FREQUENCY_TIERS` fica no laboratório.
   A home avisa se o histórico ainda é o seed, se está atrasado, ou se o
   cache manual do backtesting está prevalecendo.

## Rodando localmente

```bash
cd web
npm install
npm run dev          # http://localhost:3000, Turbopack
```

## Build de produção

```bash
npm run build         # next build --webpack (ver nota abaixo)
npm run start
```

**Por que `--webpack` no build:** a partir do Next 16, Turbopack é o bundler
padrão também para `next build`, mas ele não suporta plugins de webpack —
e o service worker do PWA (`@ducanh2912/next-pwa`, que usa
`workbox-webpack-plugin`) depende de um. Sem a flag, o build "funciona" mas
não gera `public/sw.js`, silenciosamente. `next dev` continua em Turbopack
normalmente (o service worker só importa em produção).

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `NEXT_PUBLIC_CAIXA_API_BASE_URL` | Não (tem padrão) | Host da API usada por `fetchNextDraw()` para o próximo concurso. Padrão: a API pública de terceiros [loteriascaixa-api](https://github.com/guto-alves/loterias-api) — **não é o serviço oficial da Caixa**. Aponte para outra API compatível (mesmo shape de resposta) ou para uma instância própria se preferir. |

Veja `.env.example`. Sem essa variável configurada corretamente (ou com o
serviço de terceiros fora do ar), o card de "próximo concurso" mostra o
estado offline — o resto do app (geração de jogos, backtesting) não depende
dela.

## Deploy

O projeto tem duas rotas de API (`/api/push/subscribe`, `/api/push/send`,
ambas `runtime = 'nodejs'` — usam `web-push`, que depende de `crypto` do
Node) além de tudo o mais ser estático. Isso exclui *static export*
(`output: 'export'`) como opção de deploy: o host precisa rodar Next.js de
verdade (servidor Node, container, ou uma plataforma com adapter/integração
Next.js), não só servir arquivos estáticos.

### Vercel

O workflow de CI (`.github/workflows/web-ci.yml`) inclui um passo opcional de
deploy para a [Vercel](https://vercel.com/), que só roda quando os secrets
abaixo estiverem configurados no repositório (**Settings → Secrets and
variables → Actions**):

| Secret | Descrição |
|---|---|
| `VERCEL_TOKEN` | Token de deploy da conta/organização Vercel. |
| `VERCEL_ORG_ID` | ID da organização Vercel (`.vercel/project.json` após `vercel link`). |
| `VERCEL_PROJECT_ID` | ID do projeto Vercel. |
| `DEPLOY_NOTIFY_WEBHOOK_URL` | Opcional. URL de um webhook (ex.: Slack/Discord "Incoming Webhook") que recebe um POST JSON `{"text": "..."}` a cada deploy de produção bem-sucedido. Sem esse secret, o passo de notificação é pulado. |

O CI de push/PR executa testes e build, sem publicar via GitHub Actions. Após
confirmar projeto, ambiente de produção, rollback e aprovação da versão,
execute Web CI manualmente na main e marque `publish_production`. Se algum
dos três secrets estiver ausente, a publicação solicitada falha.
Integrações Git nativas da Vercel/Netlify e outras automações podem publicar
independentemente deste workflow: revise-as antes de integrar à main.
Para preview local/manual, `npx vercel --cwd web` após conferir o destino.

### Netlify

`netlify.toml` fica na **raiz do monorepo** (não em `web/`) — é onde a
Netlify procura o arquivo antes de aplicar `base`, e é o que faz o botão
"Deploy to Netlify" do README funcionar sem configuração manual adicional.
Ele fixa `base = "web"`, o comando de build (`npm run build`, que já inclui
`--webpack` — ver acima), `publish = ".next"` (relativo a `base`) e declara
o plugin `@netlify/plugin-nextjs`, que a Netlify baixa e aplica sozinha a
partir dessa declaração.

**Sobre `publish = ".next"`:** o Next Runtime da Netlify recusa o build
quando o diretório de publicação é igual ao `base` (`Error: Your publish
directory cannot be the same as the base directory of your site`) — erro
visto na prática quando o site é criado pelo assistente da Netlify antes
deste arquivo existir, que às vezes preenche "Publish directory" com o
mesmo valor do "Base directory" no painel. Declarar `publish` aqui garante
que o valor certo viaje com o repositório, independente do que o painel
tiver herdado.

**Por que não é o novo Adapter API do Next.js 16:** a Netlify ainda não tem
um adapter verificado na [Adapter API](https://nextjs.org/docs/app/api-reference/config/next-config-js/adapterPath)
introduzida nesta versão — no momento desta configuração ela oferece sua
própria integração (`@netlify/plugin-nextjs`), o mesmo modelo usado por
projetos Next.js na Netlify há vários anos. Isso pode mudar em versões
futuras do Next.js sem exigir nada deste repositório além de atualizar o
plugin.

Conectando o repositório pelo painel da Netlify (**Add new site → Import an
existing project**), o `netlify.toml` já configura tudo — não precisa mexer
em "Build settings" manualmente. Para deploy manual via CLI:
`netlify deploy --build` (rodado a partir da raiz do repositório, onde
`netlify.toml` está).

Configure as mesmas variáveis de ambiente da tabela da Vercel (ver
`.env.example`) em **Site configuration → Environment variables** no painel
da Netlify — `NEXT_PUBLIC_*` são embutidas em build, as demais (`VAPID_*`,
`PUSH_SEND_SECRET`, `SENTRY_*`) só em runtime/build conforme o caso.

**Limitação conhecida, igual na Vercel:** o armazenamento de inscrições de
push (`src/server/pushStore.ts`) vive em memória do processo. Numa função
serverless — Netlify Functions inclusive — isso não sobrevive a cold starts
nem é compartilhado entre instâncias. Funciona para demonstração; produção
de verdade precisa trocar por um armazenamento externo (KV/Redis/Postgres),
o que já está documentado no próprio arquivo.

## Testes

```bash
npm test              # Vitest — unitários (engine, services)
npm run test:e2e       # Playwright — fluxo completo + offline (ver docs/PWA.md)
```

`test:e2e` precisa de um build de produção (`npm run build`) antes — os
testes offline dependem do service worker gerado nesse build.
