# Changelog

Todas as mudanças notáveis deste projeto são documentadas neste arquivo.

## [Unreleased]

### Adicionado (backtesting completo no programa do Windows)

- Programa do Windows (só nele): "Executar backtest" roda de uma vez os seis testes da Análise Avançada,
  nas três modalidades, e mostra uma conclusão única que desconta a quantidade de testes. A regra foi
  registrada antes do uso nos sorteios reais (`docs/estudos/resultado-unico/`). A chance de acertar não muda.
- Data de corte: atalhos "Há 5 anos" e "Máximo possível". "Há 5 anos" fica desligado na +Milionária até
  16/12/2028, porque antes disso sobram menos de 104 concursos para treinar.
- O Volante abre com a modalidade, a quantidade de jogos e o modo dos trevos do último backtest, e diz de
  onde vieram. Os pesos do histórico continuam fora dos jogos até concursos novos confirmarem um sinal.
- Cobertura combinatória nas três modalidades, com a chance do fechamento comparada à de jogos sem dezenas
  repetidas. Valor esperado com todas as faixas, prêmios médios pagos e dados do próximo concurso.

### Corrigido (valores p)

- Web: a fórmula da distribuição normal estava sem um fator, e os valores p saíam maiores que os corretos
  (0,036 em vez de 0,025 no limite usual). Atinge a tabela de poder estatístico, os testes de
  aleatoriedade e a evidência por dezena. O teste de sequência também errava com correlação negativa.

### Registrado (resultado único)

- Estudo executado uma vez, com o corte mais antigo possível: sinal no passado na Mega-Sena (0,0150, limite
  0,0167), sem sinal na +Milionária e na Quina. O da Mega-Sena é o desvio já conhecido, não uma segunda
  evidência. Nada muda na geração (`docs/estudos/resultado-unico/resultado.md`).

### Mudado (geração no programa do Windows)

- Programa do Windows (só nele): os dados do backtesting não entram mais na geração de jogos, e a
  +Milionária deixa de usar a popularidade estimada por estudos de outros países. A tela diz o que é
  exato, medido, estimado ou não usado. A chance de acertar não muda.
- O teste contra o acaso mede a velocidade do computador e ajusta a quantidade de repetições para
  terminar em cerca de um minuto.

- Mega-Sena e Quina no programa do Windows (só nele): a geração compara 5.000 lotes de mesma chance em
  vez de 200, ou 500 quando são só 2 jogos, e fica com o menos disputado. Com 4 jogos, a disputa
  estimada cai de 0,81 para 0,76 da média na Mega-Sena e de 0,79 para 0,74 na Quina. A chance de
  acertar não muda (`docs/estudos/lotes-comparados/`).

### Registrado (rede neural)

- Uma rede neural para a popularidade das dezenas não passou no critério registrado. O modelo atual
  continua (`docs/estudos/rede-popularidade/`).

- Critério do teste de uma rede neural para as dezenas, antes de treinar
  (`docs/estudos/rede-dezenas/protocolo.md`). Nada muda na geração.

- Redes das dezenas da Mega-Sena e da Quina treinadas uma vez e publicadas em 30/12/2026. O treino não
  mostrou sinal de previsão. No programa do Windows (só nele), o Placar de previsões conta a evidência
  nos concursos novos. Nada muda na geração (`docs/estudos/rede-dezenas/resultado.md`).

### Adicionado (teste contra o acaso)

- Programa do Windows (só nele): a Análise Avançada compara os pesos do histórico com os mesmos pesos
  trocados de dezena ao acaso, no processador e na placa de vídeo. Mais repetições deixam o valor p mais
  preciso. Não mudam a chance de acertar. Mega-Sena e Quina.

### Mudado (fechamento da Quina)

- Web: fechamentos da Quina com menos jogos e a mesma garantia. Com 11 dezenas e quadra garantida,
  66 jogos em vez de cerca de 82; com 13, 157 em vez de cerca de 183. O total não muda mais conforme as
  dezenas marcadas, e "Comparar tamanhos e garantias" mostra o número exato.

### Desempenho (backtesting)

- Web: a validação por períodos da Análise Avançada usa os núcleos do computador ao mesmo tempo, e os
  números aleatórios são pedidos ao navegador em blocos. Com a mesma semente, os resultados são idênticos.

## [2.5.0] - 2026-12-29

Web, extensões e instalador Windows da web 2.5.0, Android 2.3.0 (versionCode 4), desktop 1.3.0.

### Removido (limpeza)

- Web: componentes `tactile-ui` que nenhuma tela usava, com os estilos e funções que só eles usavam.

### Adicionado (design)

- `DESIGN.md` com as regras de cor, movimento e componentes.

### Mudado (Android)

- A cor do app segue a loteria: verde na Mega-Sena, azul na +Milionária e roxo na Quina, com fundos
  cinzas, como na web. Compilado no CI, não aberto em aparelho.

### Mudado (leitura das telas)

- Web: o resultado do Backtesting mostra a conclusão e três números; o restante abre em "Ver detalhes".
- Web: atalhos "Há 6 meses", "Há 1 ano" e "Há 2 anos" para a data de corte.
- Web: amarelo só para problema. Resultado estatístico e ressalva de estimativa ficam em tom neutro.
- Web: com "Reduzir movimento", o que aparece e some ganha um fade curto em vez de corte seco.

### Adicionado (fechamento e lote)

- Web: "Comparar tamanhos e garantias" mostra jogos, custo e chance de cada fechamento antes de marcar as dezenas. Na Quina o total é aproximado até as dezenas serem marcadas.
- Web: "Compartilhar lote" manda o lote inteiro, com a ressalva, no cartão dos jogos gerados e em "Meus jogos". Onde o navegador não compartilha, o texto é copiado.
- Web: botão "Limpar" no volante do fechamento.
- Web: dezenas marcadas, jogos e custo ficam presos ao pé da tela enquanto o volante rola.

### Adicionado (retorno do concurso)

- Web: o painel do lote mostra quanto o prêmio principal do concurso devolve em
  média, com o número de apostas informado ou estimado pela arrecadação.

### Desempenho

- **As outras telas não são mais baixadas na abertura**: a barra inferior e o link de privacidade deixaram de fazer prefetch. Na primeira visita, a tela escolhida é carregada no clique; depois o service worker a serve do cache.
- **Home trava menos ao abrir**: só o histórico da modalidade aberta é gravado na abertura; o das outras duas espera 8 segundos ou o momento em que você as escolhe. O espaço do histórico e do próximo concurso fica reservado, para a tela não saltar.
- **Página inicial mais rápida na primeira visita**: o aviso de privacidade agora vem no HTML e pinta junto com a página, em vez de esperar o JavaScript (ele era o maior elemento medido pelo Lighthouse). Os botões do aviso só respondem depois da hidratação.
- Trocar de modalidade não remonta mais um tema já montado nem redesenha quem só lê o contexto do tema.

### Changed
- **Tela inicial mais curta (web)**: concurso, escolhas, chance, custo e jogos ficam à vista. O detalhe da chance, a cobertura, o rateio e os testes no histórico abrem em "Entenda a conta", onde também fica o campo de apostas do concurso. A ressalva continua ao lado da chance.
- **Tela para computador (web)**: a partir de 900 px, o menu fica à esquerda e os jogos aparecem ao lado das escolhas. Botões e linhas de texto têm largura limitada. Com o texto ampliado, as colunas se empilham.
- **Cores neutras (web e extensão)**: fundo, cartões e menu deixam de ser lilases, a cor da Quina, e passam a cinzas de mesma luminosidade. O item ativo do menu usa a cor da modalidade.

### Added
- **Conferência dos jogos guardados (web)**: quando sai o resultado, cada lote de Meus jogos mostra os acertos e as faixas premiadas, com os jogos premiados primeiro. Não informa o valor do prêmio.
- **Aposta registrada e gasto (web)**: a pessoa informa o que apostou e recebeu em cada lote. Meus jogos soma o mês e o total, com um limite mensal opcional que só avisa. Tudo fica no aparelho.
- **Jogo no volante (web)**: em Meus jogos, as dezenas aparecem marcadas na grade, e o lote inteiro pode ser impresso.
- **Avisos dos lotes guardados (web)**: a tela inicial avisa quando há resultado para conferir e, na véspera e no último dia, quando há lote sem aposta registrada. As notificações são opcionais e só chegam com o app aberto. O cartão do próximo concurso também mostra o último dia para apostar.
- **Gráfico do placar (web)**: mostra a evidência depois de cada concurso, com o limite de 60 marcado.
- **Meus jogos (web)**: a tela `/meus-jogos`, aberta pela tela inicial, guarda os lotes que a pessoa escolher, com data, concurso em aberto e custo. Dá para copiar ou excluir cada lote, e desfazer a exclusão. Tudo fica no aparelho e entra na exportação e na eliminação dos dados locais.
- **Copiar o lote inteiro (web)**: um botão copia todos os jogos em um texto só, com a ressalva uma única vez.
- **Custo do fechamento antes de gerar (web)**: ao marcar as dezenas, a tela mostra quantos jogos o fechamento terá e quanto custa. Se passar do limite de 8 jogos, avisa antes.
- **Volante+ no Chrome em modo desenvolvedor** (`chrome-app/`): o app web completo como extensão que abre em janela própria, sem servidor.
- **Jogos menos disputados (web, Android e Windows)**: na Mega-Sena e na Quina, o gerador prefere as dezenas menos apostadas no Brasil, medidas nos ganhadores de cada concurso (`docs/estudos/popularidade-brasil/`). Quem acerta divide o prêmio com menos gente. A chance de acertar é a mesma. A +Milionária ainda não foi medida e segue com a aproximação anterior.
- **Mega da Virada (web)**: painel com o prêmio médio de quem acertar, já dividido entre os ganhadores, ao lado da perda esperada por aposta.
- **Apostas do concurso preenchidas (web)**: o rateio usa a arrecadação do concurso anterior. Na Mega da Virada, usa as apostas da Virada passada. Ainda é possível digitar outro número.
- **Painel de evidência por período (web)**: o painel da tela inicial compara 36 trechos do histórico e desconta a quantidade de comparações. Na Mega-Sena, o trecho 1.551 a 3.099 aparece como desvio, apresentado como hipótese em teste, com link para o placar. O método e o painel inteiro entram na calibração semanal. Os jogos gerados não mudam.
- **Placar de previsões (web)**: a tela `/placar`, aberta pela Análise Avançada, compara a previsão do modelo registrado com os resultados seguintes ao ajuste. Na Mega-Sena, avisa que os concursos 3.064 a 3.099 saíram antes do registro. Mostra as dezenas de maior peso, os acertos ao lado do esperado ao acaso, a faixa de 80% da soma e a evidência acumulada. Atualiza quando chega um concurso novo e não muda os jogos gerados.
- **Conferência com a Caixa**: os concursos 1.532 a 2.797 da Mega-Sena e os que tinham uma só fonte foram conferidos com o portal da Caixa, em dezenas, trevos e datas. A verificação de procedência passa a acusar qualquer mudança posterior nas faixas conferidas.

### Fixed
- **Gerador da extensão**: usava o desempenho histórico das dezenas, mas o texto copiado dizia que não. Agora usa o mesmo gerador da web, e o texto declara os pesos usados.
- **Resultado do Backtesting (web)**: mudava a cada execução com as mesmas opções. Agora se repete, e a tela mostra a faixa em que o acaso fica em 95% das vezes.
- **Gerador medido no Backtesting (web)**: a tela o chamava de gerador do app. O texto agora diz que ele usa os dados do backtest e que o gerador padrão não usa.
- **Alerta de histórico parado (web e extensão)**: aparecia junto de "Em dia" quando a loteria ficava mais de 10 dias sem sorteio, como na semana da Virada. "Em dia" passa a exigir uma consulta à fonte nas últimas 24 horas.
- **Dados do Backtesting nos jogos (web)**: o botão informa a validade de 24 horas. A tela inicial mostra até qual concurso os dados vão, quando vencem e um botão para voltar ao gerador padrão.
- **Foco do teclado (web)**: podia ficar escondido atrás da barra inferior.
- **Seletor de modalidade (web)**: antes de a página terminar de carregar, o rótulo escolhido ficava quase invisível.
- **Popup da extensão**: cores de cada loteria, tema escuro, botões de 44 px e aviso quando a cópia falha.
- **Tema escuro (Android e Windows)**: o texto de erro passa a usar o par escuro do Material 3.
- **Ícones (extensão e Windows)**: o roxo deu lugar ao dado verde da marca.
- **Texto e forma (web)**: títulos sem travessão, plural certo no texto copiado do fechamento e painéis da Análise Avançada com cantos arredondados.
- **Lote perdido ao navegar (web)**: os jogos gerados sumiam ao trocar de tela, recarregar ou mudar a quantidade. Agora ficam até a próxima geração, que pode ser desfeita. Depois do sorteio do concurso, a tela deixa de estimar o prêmio desse lote.
- **Lista longa do fechamento (web)**: abre com 10 jogos e o botão "Mostrar todos".
- **Chaves de consentimento (web)**: apareciam encolhidas no celular, com a bolinha fora do trilho e pouco contraste quando desligadas.
- **Aviso falso de sincronização (web)**: na primeira abertura, a tela dizia "Sem sincronização bem-sucedida" por até 60 segundos, antes de a consulta terminar.
- **Texto a 200% e tela deitada (web)**: o seletor de modalidade e a barra inferior deixam de cortar os rótulos, e o app instalado passa a girar com o aparelho.
- **Erros visíveis (web)**: o aviso de erro volta a ter a cor de erro. No Backtesting, o problema da data aparece no próprio campo, com datas em dd/mm/aaaa.
- **Teclado e leitor de tela (web)**: a barra inferior é uma região de navegação com a tela atual indicada, e as tabelas largas rolam pelo teclado.
- **Números do rateio (web)**: usam vírgula decimal.
- **Ícones (web)**: o ícone roxo e o favicon padrão deram lugar ao dado no verde da marca, com versão própria para recorte no Android.
- **"ACUMULADA!" em todo concurso (web)**: o selo aparecia mesmo quando o último concurso tinha ganhador.
- **Retorno da Mega da Virada (Android)**: a tela mostrava 76% do valor apostado, porque contava as apostas do concurso comum anterior. Agora usa as apostas da última Virada, o prêmio anunciado e a divisão 90/5/5: cerca de 36%. Depois de um concurso especial, a tela deixa de estimar em vez de usar a arrecadação dele.
- **Divisão por faixa da Mega-Sena (Android e Windows)**: desde o concurso 3.073, a quina e a quadra ficam com 10% do prêmio cada uma. O app usava 13% e 15%.
- **Número de jogos cortado (web)**: o campo "Quantos jogos" mostrava só a metade de cima do número.
- **Textos sobre o histórico (web)**: a tela inicial e a tela Sobre ainda descreviam a regra antiga dos pesos históricos.

### Changed
- **Jogos logo após gerar (web)**: a tela e o foco vão até os jogos, que agora vêm antes dos painéis. Os cenários de sensibilidade ficam em "Entenda a conta"; a ressalva continua sempre visível.
- **Backtesting começa pela conclusão (web)**: a média de acertos e o esperado ao acaso aparecem em uma frase, e a seta da tabela deixa de usar verde e vermelho.
- **Aviso de privacidade menor no celular (web)**: aceitar e rejeitar ficam lado a lado, com a mesma largura.
- **Textos (web)**: saem termos internos, como "Módulo B" e "BACKTEST_TIERS", e plurais como "aposta(s)".
- **Trava do gerador no Android e no Windows**: a frequência do histórico deixa de influenciar as dezenas e os trevos sugeridos. Como na web, os pesos históricos só entram com evidência 60 em concursos novos e dezenas conferidas na Caixa. A tela mostra a origem dos pesos, e continua possível usar os dados do próprio backtest.
- **Análise Avançada em segundo plano (web)**: os testes de aleatoriedade, a comparação de estratégias e a simulação de banca rodam fora da thread da tela, que continua respondendo durante o cálculo. Antes, a tela da Quina podia travar por mais de dois minutos em um celular lento. Trocar de modalidade ou sair da tela cancela o cálculo. Os resultados são os mesmos para as mesmas sementes.
- **Trava do gerador (web)**: os pesos históricos só entram na sugestão com evidência 60 em concursos posteriores ao registro do critério e com as dezenas conferidas na Caixa. A comparação de prêmios que decidia antes continua no backtesting, só como diagnóstico. Os pesos seguem desligados e os jogos gerados não mudam. Os cenários de sensibilidade passam a usar os pesos registrados.

## [2.4.0] - 2026-12-22

Web e extensões 2.4.0, Android 2.2.0 (versionCode 3), Windows 1.2.0.

### Changed
- Android e desktop passam a calcular o retorno esperado com 41,68% da arrecadação para prêmios nas três modalidades (MP nº 1.407, de 10/12/2026). Antes usavam 43,35% (Mega-Sena e +Milionária) e 43,79% (Quina). Se a MP não virar lei, o valor precisa ser revisto.
- Histórico embutido atualizado: Mega-Sena até o concurso 3099 (15/12/2026), +Milionária até 417 (18/12/2026) e Quina até 7192 (21/12/2026).

### Security
- Gate npm rejeita relatórios inválidos e bloqueia qualquer vulnerabilidade crítica, inclusive em pacotes da baseline. CI audita também a extensão e seu popup.
- CI Desktop usa token somente leitura no build, reservando escrita ao job de release; certificado temporário é removido mesmo em falha e assinatura fica restrita a tags.

- A política em `/privacy-policy.html` passa a descrever analytics, diagnóstico e push, em vez de afirmar que não há coleta. O diagnóstico de servidor (Sentry) fica desligado, salvo `SENTRY_SERVER_ENABLED=true`, e o do navegador revalida o consentimento antes de enviar.
- A Klivfy Tecnologia e Consultoria em TI LTDA (CNPJ 68.027.889/0001-34) passa a constar como desenvolvedora, mantenedora e controladora no rodapé, nas políticas, no README, na licença e nos metadados do desktop e das extensões.
- O contato de privacidade passa a ser `privacidade@klivfy.com` no app e na política pública.
- `vite` 8.3.7 (dev, via Vitest) e `cross-spawn` 7.1.1 corrigem os avisos críticos do `npm audit`; a baseline perde nove pacotes que o audit não reporta mais.

### CI / Distribuição
- Relatórios Playwright HTML e traces são preservados em falhas; APK, instaladores Windows e extensões incluem manifestos SHA-256.
- Procedência executa a camada online também em PRs, sem tratar indisponibilidade de fontes como aprovação online.
- O deploy Vercel do GitHub Actions exige execução manual na main com publicação explicitamente selecionada; sem configuração, falha. Integrações de deploy externas devem ser verificadas separadamente.

### Changed
- **Confiabilidade do lote exportado**: a cobertura só entra no texto copiado
  ou compartilhado depois de conferência por estrutura, função geradora,
  re-rotulagem e Monte Carlo. Protocolo em
  `docs/estudos/confiabilidade-exportacao/protocolo.md`. A conferência não
  mede vantagem preditiva.
- **Integridade das exportações (spec 004, US4)**: Android e desktop recusam
  fechamento com garantia na Quina e na +Milionária com o mesmo motivo
  (`ClosureRefusal`). No desktop, a Mega-Sena passa a usar o covering design
  verificado do `ClosureDesigner`, em vez de sorteio ponderado no pool.
- **Integridade das exportações (spec 004, US5)**: a home e a extensão avisam
  quando a sugestão usa o seed, quando o histórico salvo está atrasado, e
  quando o cache manual do backtesting prevalece. O desktop declara que o
  CSV não persiste entre sessões.
- **Integridade das exportações (spec 004, US3)**: o backtest da tela principal
  mede o gerador de produção (`BACKTEST_TIERS` + desempate de popularidade) e
  declara essa estratégia no relatório. O laboratório mantém `FREQUENCY_TIERS`
  e `frequency-pure` com rótulo distinto. O benchmark `tier-weighted` passou a
  usar o mesmo gerador de produção.
- **Integridade das exportações (spec 004, US2)**: web e Kotlin não reutilizam
  dezenas entre jogos do lote (D1). Se o universo ou o pool só comporta M
  jogos e o usuário pediu N, a UI e o texto exportado declaram M de N.
- **Integridade das exportações (spec 004, US1)**: copiar/compartilhar jogos na
  web e na extensão inclui rodapé de framing (cobertura ou garantia
  condicional + sem alegação preditiva). Painel de cobertura/fechamento na
  home exibe o mesmo aviso. Decisões de produto do épico: D1 sem reuso de
  dezenas (US2), D2 recusa unificada de fechamento fora da web,
  D3 backtest do caminho manual mede o gerador de produção.

### Changed
- As primitivas táteis passaram a valer nas telas do app (seletor segmentado,
  gerar jogos, backtesting, consentimento, exclusão de dados e avisos). A rota
  `/laboratorio` foi removida.

### Added
- Primitivas `tactile-ui` com tokens de física espacial e de efeitos
  (`web/src/lib/motion-tokens.ts`). Não altera o motor estatístico.
- `web/src/engine/exportFraming.ts` e testes — formatação pura do texto
  exportado (spec `004-suggestion-export-integrity`).
- Harness de calibração estatística (Fase 1 do plano de confiabilidade,
  `web/src/engine/calibration/`): catálogo único do contrato de significância
  (`catalog.ts`), gerador determinístico de históricos honestos
  (`honestHistory.ts`, mulberry32 com semente pública), runner Monte Carlo com
  intervalo de Wilson (`runner.ts`) e teste de fumaça que mede o falso-positivo
  real dos métodos expostos e reprova uma sonda deliberadamente mal calibrada.
  Política em `docs/calibration-contract.md`; FPR medido em N = 300: 0,0–3,7%
  para os cinco métodos smoke (α = 5%).
- Relatório de auditoria reciclável (Fase 2 do plano de confiabilidade,
  `scripts/audit-report.mjs`): executa o harness com N configurável
  (padrão 2.000, tolerância estrita do contrato) e registra JSON estruturado +
  PDF legível com a identidade completa da auditoria — commit, versão do
  pacote, data UTC, sementes e SHA-256 do seed embutido de histórico —,
  veredito por método contra o contrato, recomputação independente dos métodos
  exatos (BigInt e varredura própria do fechamento, com controle negativo) e
  digest de conteúdo (`contentSha256`) para comparação byte a byte entre
  execuções do mesmo commit. Código de saída pronto para o gate de CI (Fase 3).
- Gate de calibração em CI (Fase 3 do plano de confiabilidade,
  `.github/workflows/calibration.yml`): job bloqueante que executa
  `npm run audit` com N = 2.000 históricos honestos e tolerância estrita
  (α + 2 p.p.) — semanalmente (segundas, 03:00 UTC), a cada release publicada
  e sob demanda. A partir desse N o relatório mede o catálogo inteiro de
  métodos monte-carlo: o walk-forward (significância por corte com correção
  de Bonferroni) ganhou adaptador com configuração declarada e semente
  pública, e `deferred[]` nasce vazio no gate. JSON + PDF da execução ficam
  de artefato por 90 dias, inclusive em falha. FPR medido em N = 2.000:
  0,1–3,5% (walk-forward 0,3%), todos PASS; sonda 49,6% reprovada.
- `web/scripts/collect-portal-snapshot.mjs` e `update-history-seed.mjs --only`.

- **Testes dourados de paridade web–Kotlin** (Fase 4 do plano de
  confiabilidade, frente 1 — `docs/golden-parity.md`): fixtures JSON
  versionadas (`shared/src/commonTest/resources/golden/`) geradas pelo motor
  TypeScript com a verdade matemática canônica — frações exatas de
  probabilidade por faixa (BigInt/BigInteger reduzidos), grade completa de
  classificação, apostas/concursos canônicos e invariantes de fechamento
  C(10,6,3) e C(10,6,4). O motor Kotlin compartilhado reproduz a mesma
  verdade nos dois alvos JVM (`:shared:desktopTest` no CI; local sem
  Android SDK via `scripts/kotlin-golden-check.sh`), e o teste anti-deriva
  da web re-gera as fixtures e exige igualdade byte a byte. Verificação
  negativa executada: fração da Sena sabotada é rejeitada com as duas
  divergências esperadas. Assimetrias declaradas no documento (fechamento
  Kotlin só Mega-Sena; RNGs diferentes por projeto).
- **Procedência automatizada do histórico** (Fase 4, frente 2 —
  `docs/historico.md`): o workflow `provenance.yml` agenda
  `scripts/provenance-check.mjs` semanalmente (quintas, 04:00 UTC), a cada
  push nos dados e sob demanda — camada offline (seed × regras × espelho
  independente versionado + SHA-256 de procedência) e camada online
  (fontes ao vivo cruzadas por concurso; divergência entre fontes ou contra
  o seed acende alarme; fonte sem resposta é declarada, nunca falha).
  Relatório JSON como artefato por 90 dias, com commit e digest do seed.
  Núcleo puro sob controle positivo e negativo (15 testes): seed real
  aprovado, dezena sabotada detectada no concurso exato.
- **Clareza da interface** (Fase 4, frente 3): o painel de evidência exibe
  o IC de Wilson 95% da frequência da dezena mais observada junto da
  conclusão — com a declaração de que 1 em cada 20 intervalos fica fora por
  construção — e o tamanho da amostra com o mínimo para o teste valer,
  ao lado do viés mínimo detectável que já existia (`numberEvidence`
  ganha `ciLower`/`ciUpper` por linha).

- Modalidade **Quina** na web (5 dezenas de 1–80, aposta de 5 a 15, R$ 3,00, quatro
  faixas): regras e chances exatas, histórico embutido (7.149 concursos, 1994-03-13 a
  2026-10-22, conferido concurso a concurso contra o portal da Caixa em dezenas e
  datas), sincronização, geração de jogos e fechamento (terno e quadra).
- Modalidade **Quina** no Android e no desktop: regras e prêmios espelhando a web
  (quatro faixas — quina, quadra, terno e duque —, aposta de R$ 3,00), seed de
  7.149 concursos, volante e backtest. O fechamento com garantia segue
  indisponível nessas plataformas (as tabelas de cobertura são de jogos de 6
  dezenas): a guarda recusa em vez de prometer errado.

### Fixed
- `isValidDraw` aceitava trevos em modalidades sem trevo.

### Changed
- Preço da aposta simples e dezenas sorteadas passam a ser por modalidade (sem mudar
  Mega-Sena nem +Milionária).
- (Onda 1 da revisão, já em `volante-fixes`) O sorteio da tela principal passou a ser
  **dirigido pelo backtest** (`BACKTEST_TIERS`): cada jogo sai de 12 candidatas
  geradas pelos tiers de desempenho, ficando com a menos popular — no lugar das 64
  candidatas uniformes com estratégia fixa `UNPOPULAR` descritas no bloco 2.3.0.
  `strategyLabel` virou rótulo de exibição; não há mais seleção de estratégia na UI.

## [2.3.0] - 2026-10-06

Laboratório web (`web/`): consolida segurança, precisão das sugestões, métodos
estatísticos adicionais, histórico completo e a revisão de design. Não altera
app Android, desktop nem extensão.

### Added
- Fechamento por cobertura combinatória (`web/src/engine/closureDesigner.ts`):
  o modo Fechamento agora existe na tela principal, com seletor de dezenas e
  contrato explícito ("N jogos · R$ X — se t ou mais das suas dezenas saírem,
  algum jogo acerta t ou mais"). A garantia é construída por set cover guloso
  com reinícios e poda, e provada por verificação exaustiva (`verifyClosure`)
  para todos os pools de 7 a 15 dezenas. C(10,6,4) sai com 20 jogos, a melhor
  cota conhecida. Só se oferecem garantias que podem pagar prêmio na modalidade.
- Evidência estatística sobre a frequência das dezenas
  (`web/src/engine/numberEvidence.ts`, `EvidencePanel`): teste bilateral por
  dezena com Bonferroni, qui-quadrado global, poder e viés mínimo detectável,
  e veredito (`COMPATIVEL_COM_ACASO`, `DESVIO_SIGNIFICATIVO`,
  `AMOSTRA_INSUFICIENTE`). Calibrado por simulação: falso-positivo global de
  5,8% em 400 históricos honestos.

- Métodos estatísticos adicionais (ver `docs/metodos-estatisticos-adicionais.md`):
  fator de Bayes omnibus e esparso com p-valor sempre válido e encolhimento por
  Bayes empírico (`bayesEvidence.ts`); testes de colisão e de espectro de
  sobreposição entre concursos (`drawDependence.ts`); chance de a garantia do
  fechamento valer e chance acumulada (`betPlanning.ts`).
- Fechamentos por recozimento simulado (`closureTables.ts`,
  `web/scripts/covering-search.mjs`): C(12,6,4) cai de 51 para 41 jogos (ótimo
  provado), C(11,6,4) de 36 para 32, C(14,6,4) de 107 para 80, com verificação
  exaustiva e o guloso como reserva.

- Histórico real completo e sempre atualizado (ver `docs/historico.md`): seed
  embutido com Mega-Sena 1..3063 e +Milionária 1..393 (até 27/09/2026), validado
  e conferido contra um espelho independente; sincronização dirigida pelo que
  falta (`historySync.ts`), com fontes em cascata, validação estrutural,
  preenchimento de lacunas, verificação ao abrir/voltar à aba/a cada 30 min, e
  painel com o intervalo, a data do último concurso e o estado de completude.
- Os testes de evidência (frequentista e bayesiano), a colisão e o painel passam
  a cobrir também os trevos da +Milionária; `modalityParity.test.ts` roda todos
  os métodos nas duas modalidades.

### Fixed
- Acessibilidade e modo escuro, a partir de uma revisão de design da tela principal:
  - **Modo escuro na primeira carga** deixava os cartões claros com texto branco
    (contraste 1,02:1). O tema agora troca claro/escuro por variáveis CSS
    (`prefers-color-scheme`), sem trocar em JavaScript depois da hidratação.
  - **Texto em `rem`**: com `px` o texto ignorava a preferência de tamanho do
    sistema. Os rótulos da barra inferior têm tamanho fixo de propósito.
  - **Contraste das cores das modalidades** (verde da Mega-Sena 3,07:1 com branco;
    azul da +Milionária 2,53:1 no escuro): todos os pares passam em 4,5:1.
  - **Alvos de toque de 44 pt** (chips 32, segmentado 36, dezenas do fechamento
    29×36 com 4 pt de folga, polegar do slider 20); o slider de 3 valores virou
    controle segmentado; foco do teclado com contorno de 2 px.
  - Painel de evidência com "Ver detalhes" e plural correto; avisos de status
    deixam de empurrar a tarefa principal; um só estilo de seletor; splash de
    0,7 s (era 2,5 s) e desligado com "Reduzir movimento"; fonte do sistema no
    lugar do `@import` do Google Fonts.
- O seed offline era sintético (PRNG): sem rede o app analisava sorteios
  inventados. Agora é o histórico real; a fixture sintética ficou só para a
  guarda de auditoria, e os concursos sintéticos são removidos do banco dos
  usuários que os receberam.
- O cache de desempenho `auto` nunca era invalidado: a análise ficava presa ao
  histórico de quando foi gerada. Agora é recalculado quando o histórico avança.
- O "próximo concurso" exibia o número do último sorteado (a API traz o do
  próximo em `proximoConcurso`).

### Changed
- O painel de evidência deixa de afirmar "não" quando o histórico é curto demais
  para detectar viés moderado: passa a dizer que falta dado.
- A estratégia de sorteio padrão passa a ser `UNPOPULAR`: cada jogo é o menos
  popular entre 64 candidatos uniformes. Não altera a chance de ganhar; reduz a
  divisão do prêmio (pelo modelo do app, cerca de +12% no valor condicional a
  ganhar com 30 milhões de apostas, para o percentil 5 de popularidade). Os
  trevos passam a ser sorteados uniformemente. A estratégia por tiers de
  frequência continua disponível (`strategy: 'FREQUENCY_TIERS'`) e é a usada
  pelo backtest e pelo benchmark, que existem para medi-la.

## [2.2.0]

Laboratório estatístico de loterias (`web/`) — nenhuma mudança de código
Android ou desktop neste lançamento.

### Added
- Rateio de prêmio (`web/src/engine/unpopularity.ts`, `payoutShare.ts`):
  porta do modelo de aglomeração/popularidade do Android, exposta na tela
  principal via `PayoutSharePanel` e por jogo em `GameCard`, condicionada ao
  usuário informar o número de apostas do concurso.
- Auditoria de anomalias pré-registrada — Módulo A (`web/src/engine/audit/`):
  A1 (uniformidade de dezenas/trevos), A2 (independência entre concursos),
  A3 (distribuição da soma), A4 (ganhadores vs. Poisson, com limitação
  declarada), A5 (replicação nas duas metades do histórico); linha de base
  simulada, correção de Bonferroni sobre o total de testes executados,
  efeito mínimo detectável a 80% de poder. Guarda de procedência
  (`provenance.ts`) recusa dado sintético ou não identificado.
- Primeira execução real do Módulo A sobre um espelho de terceiros dos
  resultados da Caixa (`data/mirrorSnapshot/`, 2.797 concursos da Mega-Sena
  e 199 da +Milionária) — nenhuma anomalia confirmada em nenhuma das duas
  modalidades.
- Método de previsibilidade pré-registrado — Módulo B (`moduleB.ts`):
  separa cronologicamente 20% do histórico para confirmação, escolhe
  estratégia candidata por benchmark com Bonferroni entre 5 estratégias, e
  só aprova alegação preditiva se a vantagem replicar em >=80% dos cortes
  walk-forward de confirmação. Sugestão de jogos — Módulo C (`moduleC.ts`):
  orçamento redefinido em quantidade de jogos (sem valor em reais nunca
  informado); usa a estratégia aprovada pelo Módulo B ou, no caso esperado
  de nenhuma aprovação, o motor padrão com aviso explícito de equivalência
  ao sorteio aleatório. Rodados sobre o mesmo espelho real: nenhuma
  estratégia aprovada em nenhuma das duas modalidades.
- `netlify.toml` (raiz do monorepo) e `web/.nvmrc`: segundo caminho de
  deploy além da Vercel, via `@netlify/plugin-nextjs`; botão "Deploy to
  Netlify" no README; seção correspondente em `docs/WEB.md`.

### Changed
- `retention-days` reduzido em todos os artefatos de CI (Android, desktop,
  web) para conter o acúmulo que esgotou a cota de armazenamento do
  GitHub Actions da conta.

## [2.1.0]

Lançamento da plataforma desktop Windows (`desktop/`) — o app passa a rodar
como Android, web e agora também um nativo Windows. Nenhuma mudança de
código Android ou web neste lançamento.

### Added
- Módulo Kotlin Multiplatform `shared/`: domínio (backtesting, geração de
  jogos, modelos) extraído de `app/` — já era Kotlin puro, sem mudança de
  comportamento. `app/` passa a depender de `:shared` em vez de conter esse
  código diretamente.
- App desktop para Windows (`desktop/`, Compose Multiplatform): telas de
  Volante e Backtesting adaptadas das equivalentes Android, atalhos de
  teclado (Ctrl+G gera jogos, Ctrl+B vai para Backtesting, F11 tela cheia),
  importação de histórico via CSV (sem persistência própria ainda — ver
  `docs/DESKTOP.md`).
- Desktop: bandeja do sistema (Abrir/Ver próximo concurso/Sair) com
  notificação nativa quando um novo concurso é detectado, verificação
  periódica em background e busca do próximo concurso (`GetNextDrawInfoUseCase`
  movido de `app/` para `:shared`, junto com `CaixaLotteryApi` — também
  Kotlin/JVM puro).
- Desktop: preferências (`java.util.prefs`) para última loteria, tema e
  tamanho da janela; tema sincronizado com o do Windows (detecção via
  registro) com botão de alternância manual; janela redimensionável com
  mínimo 600×400; tooltips nos botões principais.
- `.github/workflows/desktop-ci.yml`: compila e empacota `.msi`/`.exe` de
  verdade num runner `windows-latest` (empacotamento nativo não permite
  cross-compilation a partir de Linux/macOS), com assinatura Authenticode
  opcional via `signtool` quando o repositório tiver certificado configurado.
  Em tags `v*-desktop`, também publica os instaladores como Release draft
  do GitHub.
- `docs/WINDOWS.md`: processo de build, assinatura e submissão à Microsoft
  Store (MSIX), checklist de atualização de versão e troubleshooting.

## [2.0.0]

Lançamento da plataforma web (`web/`) — o app deixa de ser só Android.
Nenhuma mudança de código no app Android neste lançamento.

### Added
- Volante+ Web (Next.js 16, TypeScript, MUI/Material Design 3): páginas de
  Volante, Backtesting e Sobre, com o mesmo motor de análise/geração do
  Android reescrito em TypeScript puro (`web/src/engine/`).
- Persistência local via Dexie/IndexedDB (`web/src/services/db.ts`) e busca
  do próximo concurso via API pública de terceiros (`web/src/services/caixaApi.ts`).
- PWA: manifest, service worker (`@ducanh2912/next-pwa`), cache offline
  (cache-first para assets estáticos, network-first para a API da Caixa,
  stale-while-revalidate para imagens) — ver `docs/PWA.md`.
- Extensão de navegador (Chrome, Edge, Firefox) em `extension/`: popup que
  abre a instância configurada do Volante+ web numa aba — ver `docs/EXTENSOES.md`.
- Testes end-to-end (Playwright) cobrindo o fluxo completo de geração de
  jogos e o funcionamento offline.
- CI da web (`.github/workflows/web-ci.yml`): lint, testes, build, e2e,
  empacotamento das extensões e deploy opcional na Vercel.
- `docs/WEB.md`, `docs/PWA.md`, `docs/EXTENSOES.md`.

## [1.1.0]

### Added
- `NextDrawDto`, `NextDrawInfo` e `GetNextDrawInfoUseCase`: data e prêmio
  estimado do próximo concurso, com fallback gracioso (`null`) quando a API
  falha ou o dado ainda não está disponível.
- `NumberPerformance`/`PerformanceTier` e `BacktestAnalyzer`: derivam o
  desempenho histórico de cada dezena a partir da janela de treino de um
  backtest.
- `GameGenerator.generateWithPerformances`: geração de jogos baseada em
  tiers de desempenho ("Backtest-Driven"), priorizando ~70% das dezenas do
  tier `TOP` por jogo.
- `GenerationStrategy.BACKTEST_DRIVEN`: nova estratégia selecionável na
  tela de Volante quando há dados de um backtest no `PerformanceCache`.
- `PerformanceCache` (`ui/navigation/NavGraph.kt`): cache em memória que
  leva o resultado de um backtest da tela de Backtesting para a tela de
  Volante.
- Botão "Usar estes dados para gerar jogos" na tela de Backtesting,
  navegando para a tela de Volante com os dados já carregados no cache.

### Changed
- `GameGenerator.MAX_GAMES`: 10 → 5.
- `GameGenerator.MIN_GAMES`: novo, valor 2 (antes o mínimo implícito era 1).
- Defaults e chips de quantidade de jogos nas telas de Volante e
  Backtesting ajustados para o novo intervalo (2..5).

### Removed
- Opção de lote de 10 jogos nas telas de Volante e Backtesting (teto
  agora é 5).
