# Protocolo do teste contra o acaso, versão 1

Definido em 30/12/2026, antes de executar este teste sobre o histórico real. Os concursos usados aqui já foram vistos em estudos anteriores. **O resultado é um diagnóstico e não confirma vantagem, qualquer que seja.** A confirmação exige concursos que nenhum estudo viu.

## Pergunta

Os pesos que o backtesting calcula no período de treino levam a mais acertos, ou a menos, no período de validação do que os mesmos pesos distribuídos ao acaso entre as dezenas?

A hipótese nula é que a ligação entre peso e dezena não carrega informação sobre os concursos seguintes. Sob sorteio uniforme e independente, ela é verdadeira.

## Dados

Histórico embutido em `web/src/data/history/`, de fonte de terceiros. Parte dos concursos foi conferida com uma segunda fonte, conforme `meta.json`.

| Modalidade | Concursos | Último | SHA-256 do arquivo |
|---|---:|---|---|
| Mega-Sena | 3.099 | 15/12/2026 | `f88207b42cdb9d87a7d65d186b5bfaa78942a74c57f6b238dea4cec3b82b88c4` |
| Quina | 7.192 | 21/12/2026 | `573e642526b6ddb6ab178d5f2d4f83b4bda82cd723aac09376de30e53d0457ba` |

A execução confere os dois hashes e para se algum for diferente.

A +Milionária fica fora. A validação teria cerca de 100 concursos, e o cálculo ainda não inclui trevos nem a popularidade usada nela.

## Desenho

| Item | Valor |
|---|---|
| Corte | Data do concurso na posição `floor(0,75 × n) − 1`, em ordem de concurso a partir de 0 |
| Treino | Concursos com data até o corte, cerca de 2.324 (Mega-Sena) e 5.394 (Quina) |
| Validação | Concursos com data posterior, cerca de 775 (Mega-Sena) e 1.798 (Quina) |
| Pesos | `analyzeBacktest` só com o treino, 200 rodadas por dezena |
| Jogos por concurso | 5, sem dezena repetida entre eles |
| Gerador | O de produção: tiers 70/20/10 e escolha da menos popular entre 12 candidatas |
| Semente | 20261230, na análise e na simulação |
| Repetições | 20.000 com rótulos permutados, mais a observada |
| Lotes por concurso | 1 |

A repetição observada mantém os pesos nas dezenas de origem. Cada permutada sorteia uma nova atribuição dos mesmos pesos às dezenas e gera novos jogos para os mesmos concursos. A popularidade continua ligada à dezena. O cálculo completo está em [`docs/calculo-gpu.md`](../../calculo-gpu.md).

## Estatística e decisão

- **Estatística principal:** total de acertos de dezenas na validação, equivalente à média por jogo.
- **Valor p bicaudal:** `(1 + k) / (R + 1)`. `k` conta as permutadas cuja distância até a média das R + 1 repetições é maior ou igual à da observada. A média inclui a observada.
- **Margem da simulação:** intervalo de Wilson de 95% para `k / R`.
- **Alfa:** 5% para as duas modalidades juntas. Com Bonferroni, 2,5% para cada uma.
- **Leitura complementar:** a taxa de apostas premiadas, com o mesmo cálculo de valor p. Ela é descritiva e não entra na decisão.

| Resultado | Leitura |
|---|---|
| `p > 0,025` | Consistente com o acaso. Não prova que o sorteio é uniforme |
| `p ≤ 0,025`, acertos acima da média | Desvio acima do acaso nestes concursos, já vistos. Não confirma vantagem |
| `p ≤ 0,025`, acertos abaixo da média | Desvio abaixo do acaso nestes concursos, já vistos |

A decisão usa o valor p. Se o intervalo de Wilson incluir 0,025, o resultado publicado diz que a simulação está no limite e mantém a decisão.

Nenhum resultado autoriza mudar o gerador, liberar pesos históricos ou alegar aumento de chance. A trava do gerador continua decidida só pela evidência em concursos novos, em [`protocolo-trava.md`](../previsibilidade-v2/protocolo-trava.md).

## O que já se sabia

- O estudo de [previsibilidade, versão 2](../previsibilidade-v2/resultado.md) achou um desvio de frequência na Mega-Sena nos concursos 1.533 a 3.063. O trecho cobre o fim do treino e quase toda a validação deste teste. Um valor p baixo na Mega-Sena pode refletir esse mesmo desvio e não seria uma segunda evidência.
- O estudo de [backtesting e sugestão](../backtest-sugestao/resultado.md) mediu o mesmo gerador com corte de 75%, em histórico um pouco mais curto e com 4 jogos: 0,6224 acerto por jogo na Mega-Sena, para 0,6000 esperado, e 0,3139 na Quina, para 0,3125.
- Uma medição de velocidade rodou poucas repetições permutadas sobre os 20% finais do histórico real das duas modalidades e mostrou a média e o desvio delas. Não calculou o valor observado com os pesos de origem.

O corte de 75% já era o dos estudos anteriores. Os 5 jogos foram escolhidos em históricos sintéticos.

## Capacidade do teste

- Uma diferença de cerca de 0,019 acerto por jogo na Mega-Sena e 0,011 na Quina chega ao limite de 2,5%.
- Em históricos sintéticos do mesmo tamanho, com seis dezenas favorecidas no treino e na validação, o teste acusou 100 de 100 com peso 3 nas duas modalidades. Com peso 2, acusou 91 na Mega-Sena e 67 na Quina. Com peso 1,5, 35 e 23.
- Com desvio aleatório de 7% em todas as dezenas, acusou 25 de 100 na Mega-Sena e 33 na Quina. Um resultado consistente com o acaso não descarta um desvio desse tamanho.
- Mais repetições só estreitam a margem do valor p. O limite vem do número de concursos e da sorte dos jogos gerados na repetição observada.

## Antes de executar

1. Este arquivo está publicado em commit anterior ao da execução.
2. Os três testes da seção 10 de [`docs/calculo-gpu.md`](../../calculo-gpu.md) passaram no mesmo commit que será executado: chance exata, controle negativo e controle positivo. A falha de qualquer um impede a execução.
3. A execução ocorre uma vez, por `node scripts/null-test-study.mjs`, na CPU. Repetir o comando dá os mesmos números.

O resultado sai em `resultados.json` e `resultado.md`, nesta pasta, com o commit, os hashes, os concursos de cada período, os totais, os valores p e as margens. Ele é publicado também se for consistente com o acaso ou se os controles falharem.

## Uso na tela

A Análise Avançada do programa do Windows usa a mesma semente, o mesmo corte proporcional e os mesmos 5 jogos sobre o histórico do aparelho. Com concursos novos, o corte anda e o número pode mudar. Sem GPU, a tela usa as primeiras 5.000 repetições. Rodar o teste a cada concurso aumenta a chance de um alarme em algum momento, por isso a tela é um diagnóstico e não registra confirmação.

A tela só é liberada depois da publicação do resultado deste protocolo.

## Mudanças proibidas

Corte, jogos por concurso, rodadas da análise, semente, repetições, estatística, alfa e leitura não mudam depois de ver o resultado. Qualquer mudança vira versão 2, julgada só por concursos posteriores a 15/12/2026 (Mega-Sena) e 21/12/2026 (Quina).
