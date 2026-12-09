# Viabilidade de lotes de até oito jogos

Estudo do Volante Plus no commit `a08ed68`. O escopo é oferecer de dois a oito jogos avulsos distintos por concurso na Mega-Sena, na Quina e na +Milionária, com a mesma quantidade disponível no backtesting e nas ferramentas que operam sobre lotes. A versão web foi medida em um protótipo isolado. Android, desktop e extensão foram examinados pelo código.

## Cobertura e custo por concurso

Oito jogos com dezenas disjuntas cabem nas três modalidades. São 48 dezenas de 60 na Mega-Sena, 40 de 80 na Quina e 48 de 50 na +Milionária. Oito bilhetes simples distintos cobrem exatamente oito resultados que pagam o prêmio principal. Para calcular a chance de qualquer prêmio, conta-se cada resultado favorável ao lote uma única vez, mesmo quando ele premia mais de um bilhete. A contagem pressupõe sorteios uniformes e, na +Milionária, independência entre as dezenas e os trevos. [Demonstração e modelo combinatório](estudo.md)

| Modalidade | Algum prêmio com 4 | Algum prêmio com 8 | Cobertura exata com 8 | Custo de 8 jogos simples |
|---|---:|---:|---:|---:|
| Mega-Sena | 0,17410% | 0,34820% | 174.320 de 50.063.860 | R$ 48 |
| Quina | 11,52372% | 22,56824% | 5.425.408 de 24.040.016 | R$ 24 |
| +Milionária econômica | 32,98899% | 59,73458% | 142.383.640 de 238.360.500 | R$ 48 |

Passar de quatro para oito dobra o custo. A chance de receber algum prêmio cresce na proporção de 2,00× na Mega-Sena, 1,96× na Quina e 1,81× na +Milionária. A métrica conta prêmios de qualquer valor, inclusive abaixo do custo do lote. Os preços são os de referência registrados no projeto. [Contagens e exemplos de bilhetes](resultados.json) · [Regras e preços](../../../web/src/engine/prizeRules.ts)

Na +Milionária econômica, o arranjo dos trevos também precisa cobrir os novos tamanhos. Os exemplos ótimos abaixo, extraídos dos resultados da busca exata, admitem permutar os bilhetes e os seis rótulos. Cada dupla pertence a um bloco distinto de seis dezenas. A busca avalia os multiconjuntos de duplas, incluindo repetições, e encontra um ótimo em cada tamanho. [Busca por arranjos](modelo.py) · [Tabela em uso no motor](../../../web/src/engine/trevoCoverage.ts)

| Jogos | Um arranjo ótimo de trevos | Configurações avaliadas |
|---:|---|---:|
| 6 | 2–4, 2–3, 3–4, 5–6, 1–6, 1–5 | 38.760 |
| 7 | 2–4, 2–3, 2–6, 4–5, 3–5, 1–6, 1–5 | 116.280 |
| 8 | 2–4, 2–3, 2–6, 3–4, 4–5, 1–3, 5–6, 1–6 | 319.770 |

O modo **cobertura total de trevos** tem outra unidade. Oito conjuntos de dezenas com 15 duplas cada equivalem a 120 apostas simples, ou R$ 720 aos preços de referência. A cobertura de algum prêmio nesse cenário é 85,72750%, pois qualquer bloco com pelo menos duas dezenas sorteadas tem uma dupla que acerta trevo. O painel de probabilidade já trata a união das duplas para contar algum prêmio, mas a expectativa de jogos premiados ainda usa a probabilidade de um bilhete simples. Se esse modo ganhar um painel de oito jogos, o rótulo e a fórmula da expectativa precisam indicar se contam grupos de dezenas ou apostas simples. [Cálculo do lote concreto](../../../web/src/engine/batchOdds.ts) · [Contagem de apostas no backtest](../../../web/src/engine/backtestEngine.ts)

## Experimento com os históricos versionados

Na cópia do motor web, o teto passou de quatro a oito e a tabela de trevos recebeu as três linhas acima. A sugestão usou os históricos da revisão estudada, com os primeiros 75% de cada modalidade para treino e os 25% finais para validação. Foi usada a semente `20261209` na geração e no backtest. Os lotes de oito continham oito combinações de dezenas distintas. As probabilidades do lote sugerido, as probabilidades da prévia e a contagem combinatória acima concordaram em todas as modalidades, com diferença absoluta inferior a `2 × 10⁻¹⁴`. [Históricos versionados](../../../web/src/data/history) · [Geração e validação da sugestão](../../../web/src/engine/suggestionModel.ts)

| Modalidade | Concursos de treino / validação | Apostas de 8 jogos no backtest econômico | Concursos premiados na validação da sugestão, histórico / uniforme | Valor p pareado |
|---|---:|---:|---:|---:|
| Mega-Sena | 2.297 / 766 | 6.128 | 1 / 3 | 0,9375 |
| Quina | 5.361 / 1.788 | 14.304 | 415 / 401 | 0,2709 |
| +Milionária | 294 / 99 | 792 | 53 / 54 | 0,6196 |

As duas últimas colunas comparam estratégias com o mesmo tamanho de lote, usando os mesmos concursos de validação. Nas três modalidades, o uso dos pesos históricos também reduziu a pontuação logarítmica média em relação ao modelo uniforme. O mecanismo de validação manteve esses pesos desativados nas três modalidades. Em execução separada, o backtest da +Milionária com cobertura total registrou 792 grupos de dezenas e 11.880 apostas. [Motor do backtesting](../../../web/src/engine/backtestEngine.ts)

## Tempo de processamento

Medições em Node.js v24.22.3 na máquina Cloud, usando a mediana de cinco execuções depois de uma execução de aquecimento. A geração inclui a validação do modelo histórico e a avaliação dos candidatos. O backtesting inclui análise, geração por concurso e validação da cobertura. Tempos locais em milissegundos, sem rede, renderização, IndexedDB ou medições em celular.

| Modalidade | Geração com 4, versão de referência | Geração com 8, só teto e trevos | Geração com 8, protótipo otimizado | Backtest com 8, só teto e trevos / otimizado |
|---|---:|---:|---:|---:|
| Mega-Sena | 17,65 | 141,89 | 15,18 | 177,81 / 59,39 |
| Quina | 15,38 | 90,43 | 19,07 | 163,82 / 94,21 |
| +Milionária | 18,24 | 158,33 | 16,59 | 151,82 / 22,45 |

No protótipo otimizado, a cobertura uniforme e a sensibilidade de um rótulo por vez foram calculadas uma vez por conjunto de candidatos. Todos os candidatos daquela seleção têm o mesmo desenho de blocos disjuntos e o mesmo arranjo de trevos até permutação de rótulos. Assim, esses indicadores têm o mesmo valor para todos. Os cenários com pesos históricos simultâneos continuam sendo calculados por candidato.

Para os cenários ponderados, cada bloco e as dezenas de fora fornecem um polinômio cujos coeficientes são calculados por `subsetMass`. Para cada dupla sorteável, trunca-se o polinômio de cada jogo no maior número de acertos que ainda perde. O coeficiente de grau `K` do produto dá a massa dos resultados sem prêmio, onde `K` é o total de dezenas sorteadas. O cálculo pondera as duplas de trevos, quando houver, e normaliza pela massa total. Os dois protótipos reproduziram as mesmas contagens acima e as probabilidades ponderadas coincidiram até erro de ponto flutuante. A variante por polinômios depende de blocos disjuntos. Para jogos sobrepostos, permanece necessário calcular as células de Venn ou usar outro método que considere a sobreposição. [Método da contagem](estudo.md#3-contagem-exata) · [Avaliação de sensibilidade atual](../../../web/src/engine/batchOdds.ts)

## Mudanças para disponibilizar a função

| Área | Mudança necessária |
|---|---|
| Geração web e extensão | Usar um limite comum de oito e adicionar os arranjos de trevos no motor compartilhado pela extensão. Na web, o seletor precisa acomodar sete valores em telas estreitas. O caminho automático tem o universo completo. Se a fonte manual tiver menos de 48 dezenas elegíveis na Mega-Sena ou +Milionária, ou 40 na Quina, informar o máximo disponível antes de gerar. |
| Backtesting web | O seletor e o worker já recebem a quantidade pelo mesmo caminho. Com oito, o relatório deve distinguir apostas premiadas de concursos em que pelo menos uma aposta premiou. Comparar estratégias com a mesma quantidade e reportar a média do lote por concurso, porque os jogos do concurso compartilham o sorteio. O relatório de frequência e o comparativo da sugestão atual são avaliações diferentes. |
| Probabilidades, rateio e custo | Aumentar o limite da prévia e do lote concreto. Mostrar cobertura, custo total e quantidade real de apostas. A ferramenta de rateio percorre os jogos do lote. O valor esperado total pode somar os valores dos bilhetes, enquanto a probabilidade de lucro e o cálculo de Kelly para o lote precisam da distribuição conjunta dos pagamentos. |
| Benchmark e simulação de banca | Expor a quantidade no benchmark, que hoje usa dois jogos por padrão. A estratégia de frequência pura replica um único jogo, então o comparativo por orçamento precisa distinguir bilhetes pagos de bilhetes distintos. Para inferência, usar o concurso como unidade ou simular a referência respeitando a estrutura do lote. A simulação de banca e o benchmark atuais operam só com dezenas. Para representar as faixas completas da +Milionária, precisam gerar e conferir trevos. |
| Fechamentos | Calcular a cobertura de fechamentos concretos de até oito jogos considerando a sobreposição. Quando o usuário pedir uma garantia com limite de oito, o desenho precisa verificar a garantia dentro do limite. Cortar a lista pronta pode invalidar a garantia. |
| Android e desktop | O motor Kotlin tem teto cinco e sua própria tabela de trevos. As telas de backtesting oferecem apenas 2, 3 e 5. Para manter paridade, ampliar os seletores e a tabela, preservar a geração disjunta com universo completo e tratar a insuficiência de dezenas no lote restrito. O Kotlin atual pode aceitar repetições após as tentativas de deduplicação nesse último caso. |

A ordem proposta é habilitar a geração avulsa, a chance exata e o backtesting web juntos. Na entrega, usar a contagem da tabela como referência para 2 a 8, medir a resposta em navegador móvel e verificar o caso de dados manuais incompletos. O custo deve acompanhar a seleção de jogos e o modo de trevos. O benchmark, a banca e as interfaces nativas podem adotar o mesmo limite após suas adaptações de métricas e seleção.
