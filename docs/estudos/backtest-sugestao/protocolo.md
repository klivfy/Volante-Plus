# Protocolo de ligação entre backtesting e sugestão, versão 1

Data de definição: 20/12/2026. Este protocolo foi escrito antes da execução desta campanha sobre o histórico embutido. O mesmo histórico de terceiros já alimentou estudos anteriores, inclusive a validação pareada da sugestão e o estudo de previsibilidade. A execução histórica desta versão é retrospectiva. Os critérios abaixo não serão ajustados depois de ver o resultado.

## Pergunta

A tela de sugestões pode incorporar o resultado do backtesting de um modo que aumente, de forma replicável, a taxa de prêmio ou a média de acertos do lote sugerido, nas três modalidades: Mega-Sena, Quina e +Milionária.

A pergunta tem duas partes. A primeira é de engenharia: qual resultado do backtesting chega hoje ao gerador da tela de sugestões. A segunda é de medição: ligar esse resultado, ou ampliar a carga do backtesting, altera o desempenho fora da amostra em relação ao sorteio uniforme e em relação ao gerador que a tela já usa.

Sob sorteio uniforme, cada combinação válida tem a mesma chance condicional ao passado. Nesse caso, escolher dezenas pelo backtesting muda os rótulos do lote e não a chance de uma aposta simples. A cobertura de algum prêmio depende da estrutura do lote e da quantidade de apostas. Esta campanha mede as duas coisas.

## O que já está decidido no código e não será reaberto por este protocolo

- O corte automático da sugestão usa os primeiros 75% do histórico para ajuste e o restante, com data estritamente posterior, para validação.
- Os pesos históricos só entram na seleção quando há pelo menos 100 concursos de treino, 40 de validação, valor p pareado ≤ 0,05 e ganho logarítmico médio positivo.
- O backtesting da tela principal mede o gerador `BACKTEST_TIERS` com 200 simulações por dezena.
- O Módulo B só autoriza alegação preditiva depois de seleção e confirmação replicada contra `random-uniform`.
- Estes limiares não mudam nesta campanha.

## Caminhos comparados

Cada caminho gera lotes de 4 jogos, salvo quando a carga de jogos é o próprio objeto da medição. A semente base é `20261220`.

1. **Sugestão padrão.** `suggestCoveredBatch` sobre o treino do corte de 75%, sem preferência manual. É o caminho da tela quando o cache de desempenho é automático.
2. **Sugestão com dados do backtesting.** O mesmo modelo, com as performances de `analyzeBacktest` calculadas só no treino e passadas como preferência manual. É o caminho do botão "Usar estes dados para gerar jogos".
3. **Backtesting de produção.** `runBacktest` no mesmo corte, com o gerador `BACKTEST_TIERS` e as performances do treino. Cada concurso de validação recebe um lote novo.
4. **Referência uniforme.** O mesmo laço do backtesting, com pesos iguais para todas as dezenas.

Os caminhos 1 e 2 emitem um lote para o próximo concurso. Para pontuá-los no passado, o lote gerado no corte permanece fixo e é conferido contra cada concurso de validação. Vinte sementes, `20261220` a `20261239`, separam a sorte de um único lote. Os caminhos 3 e 4 regeneram o lote a cada concurso, como a tela de backtesting.

## Métricas

Por caminho e modalidade:

- média de acertos de dezenas por jogo, contra a média hipergeométrica;
- concursos de validação em que o lote teve pelo menos um prêmio;
- chance exata de algum prêmio do lote, quando o lote é o da sugestão;
- na validação de cobertura já existente, prêmios do lado histórico e do lado uniforme, valor p pareado, ganho logarítmico médio e se os pesos ficaram habilitados.

A unidade de incerteza da média de acertos é o concurso. Jogos do mesmo concurso compartilham o sorteio.

## Ampliação da carga

Três ampliações, medidas no mesmo corte:

1. Jogos por concurso: 2, 4 e 8, no backtesting de produção e na referência uniforme.
2. Simulações por dezena: 0, 50, 200 e 1000. Medir a estabilidade do conjunto de dezenas do tier superior entre 12 sementes. Estabilidade maior torna o ranking mais repetível. Ela não é evidência de acerto futuro.
3. Janela de validação: o corte de 75% é a janela principal. Como diagnóstico de precisão, registrar também o erro-padrão da média de acertos nessa janela e o menor desvio de acertos por jogo que ela detectaria com poder 80% e alfa 5%, usando o desvio hipergeométrico e a quantidade de jogos como amostra aproximada. Esse diagnóstico descreve o instrumento.

## Controles

Antes de interpretar o histórico real, a execução precisa:

- **Controle negativo.** Dezesseis históricos sintéticos uniformes por modalidade, 400 concursos cada, sementes `20261220` a `20261235`. Em cada painel, o backtesting de produção com 4 jogos é comparado à referência uniforme pela diferença de concursos premiados. Mais de dois painéis com vantagem do backtesting e p unilateral ≤ 0,05, em qualquer modalidade, suspende a interpretação.
- **Controle positivo.** Um histórico sintético da Mega-Sena com 400 concursos e semente `20261309`. Em 40% dos concursos, as dezenas 1 a 6 substituem o sorteio uniforme. O backtesting usa corte na metade. A média de acertos do gerador de produção na validação precisa superar a da referência uniforme. Falha nesse controle suspende a interpretação.
- **Invariância de cobertura.** Um lote disjunto da sugestão padrão e o mesmo lote com dezenas re-rotuladas precisam ter a mesma chance exata de algum prêmio, com diferença absoluta até `1e-12`.

## Critério de leitura

Uma ligação nova entre backtesting e sugestão só seria candidata a mudar o gerador se, nas três modalidades, o caminho ligado ao backtesting superar a referência uniforme na janela de validação pelo critério que a aplicação já usa para habilitar pesos, e se o controle positivo tiver detectado um viés injetado. Resultado descritivo, ganho em uma modalidade só, ou ganho que desaparece ao trocar a semente, permanece publicado e não autoriza mudança.

Ampliar jogos por concurso pode aumentar a chance de algum prêmio porque aumenta a cobertura. Esse aumento será atribuído à quantidade de apostas, não ao ranking do backtesting, quando a referência uniforme com a mesma quantidade acompanhar o mesmo salto.

## Fora de escopo

Não há busca de um corte, de uma semente ou de um limiar que faça o backtesting parecer superior. Não há alegação de que o histórico permita prever o próximo sorteio. A procedência do histórico embutido é de terceiros. O seed desta revisão termina em 27/09/2026 na Mega-Sena e na +Milionária e em 22/10/2026 na Quina. A campanha declara esse atraso em relação a 20/12/2026.
