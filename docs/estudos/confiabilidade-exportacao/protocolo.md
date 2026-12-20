# Protocolo de confiabilidade do lote exportado, versão 1

Data de definição: 20/12/2026. Este protocolo foi escrito antes de qualquer execução sobre o histórico embutido nesta campanha. O histórico de terceiros já foi usado em estudos anteriores. A execução histórica desta versão é retrospectiva. Os mesmos critérios valem para uma repetição futura.

## Pergunta

O texto exportado afirma uma cobertura combinatória do lote concreto e declara ausência de alegação preditiva. A pergunta é se essa cobertura, e a estrutura do lote que a sustenta, são reproduzidas por modelos independentes. A pergunta não é se o lote acerta o próximo sorteio.

Sob sorteio uniforme, cada combinação válida tem a mesma chance. Um lote com mais resultados cobertos tem maior chance de algum prêmio no concurso, e essa chance continua sendo a contagem de resultados cobertos dividida pelo tamanho do universo. Nenhum modelo desta campanha pode ser lido como vantagem preditiva.

## Modelos

Cada lote avulso exportável passa por cinco conferências. O fechamento com garantia fica fora desta bateria: a garantia condicional já tem verificação exaustiva própria em `closureDesigner`.

1. **Estrutura.** Cada jogo tem exatamente as dezenas da aposta simples, sem repetição, dentro do universo. Os jogos do lote são combinações distintas. Nas três modalidades, o gerador de avulsos promete dezenas disjuntas entre jogos; a conferência exige essa disjunção. Na +Milionária, cada dupla de trevos tem dois trevos distintos entre 1 e 6.
2. **Cobertura exata do motor.** `evaluateBatchCoverage` conta os resultados com algum prêmio. Esse número é a referência interna do painel e do rodapé.
3. **Função geradora independente.** Quando as dezenas são disjuntas, a quantidade de resultados sem prêmio é o coeficiente de um produto de polinômios, somado nas 15 duplas de trevos quando houver. A implementação desta via não chama `batchOdds`. A probabilidade resultante precisa coincidir com a referência até `1e-12` em valor absoluto.
4. **Invariância por re-rotulagem.** A permutação fixa `n → ((n + 6) mod N) + 1`, com os trevos inalterados, precisa preservar a probabilidade exata até `1e-12`. Renomear dezenas não muda a geometria de um lote disjunto.
5. **Monte Carlo do lote concreto.** 80.000 sorteios uniformes, semente `20261220`. O sorteio pontua o lote pelas regras oficiais de faixa, sem usar a contagem exata. A conferência passa se a probabilidade exata estiver dentro do intervalo de Wilson 95% da taxa observada. Se a meia-largura desse intervalo for maior que `max(0,002, 0,35 × probabilidade exata)`, o Monte Carlo é inconclusivo: ele não confirma e não reprova. Fora do intervalo, com resolução suficiente, a conferência falha.

## Controles

Antes de interpretar o histórico, a bateria precisa:

- aceitar um lote disjunto canônico de dois jogos da Mega-Sena, com a função geradora igual à cobertura exata;
- rejeitar um lote com a mesma combinação repetida;
- rejeitar uma probabilidade de referência deslocada em `1e-6` na comparação com a função geradora;
- aceitar a re-rotulagem desse mesmo lote canônico.

Um controle negativo que passa, ou um controle positivo que falha, suspende a interpretação.

## Histórico e o que será publicado

Depois dos controles, a campanha gera, com semente `20261220`, lotes de 4 e de 8 jogos nas três modalidades a partir do histórico embutido, e aplica a bateria a cada lote. No mesmo corte já usado pela sugestão — 75% mais antigo para ajuste e o restante para validação, com data estritamente posterior — registra a validação pareada já existente entre pesos históricos e referência uniforme: concursos, prêmios de cada lado, discordâncias, valor p e se os pesos ficaram habilitados.

Também registra, no mesmo corte, o benchmark de estratégias contra `random-uniform`, com Bonferroni. Esse benchmark descreve taxa de prêmio no passado. Ele não autoriza mudar o gerador nem o texto exportado.

A procedência do histórico embutido é de terceiros, com último concurso 3.063 da Mega-Sena e da +Milionária em 27/09/2026 e 7.149 da Quina em 22/10/2026. Qualquer resultado publica essa limitação.

## Critério de leitura

A cobertura exportada só é tratada como conferida quando estrutura, função geradora e re-rotulagem passam, e o Monte Carlo passa ou fica inconclusivo. Falha em qualquer conferência obrigatória impede tratar o número exportado como corroborado.

A validação pareada e o benchmark não entram nesse critério. Pesos históricos só permanecem elegíveis pelo critério que a aplicação já usa: pelo menos 100 concursos de treino, 40 de validação, valor p pareado ≤ 0,05 e ganho logarítmico médio positivo. Esta campanha não altera esse critério depois de ver o resultado.

## Fora de escopo

Não há busca de sinal novo, nem ajuste de limiar, nem alegação de que um modelo de frequência melhora a precisão do conjunto. Modelos adicionais entram para corroborar a contagem e a estrutura do lote exportado.
