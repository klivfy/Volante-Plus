# Protocolo do resultado único do backtesting, versão 1

Definido em 30/12/2026, antes de executar este conjunto sobre os sorteios reais. Os concursos usados aqui já foram vistos em estudos anteriores. **O resultado é um diagnóstico e não confirma vantagem, qualquer que seja.** A confirmação exige concursos que nenhum estudo viu.

## Pergunta

Os testes da Análise Avançada, lidos em conjunto, mostram um desvio maior do que sorteios honestos produzem? Se mostram, os pesos medidos no passado acompanham esse desvio nos concursos seguintes?

## Dados

Histórico embutido em `web/src/data/history/`, de fonte de terceiros.

| Modalidade | Concursos | Último | SHA-256 do arquivo |
|---|---:|---|---|
| Mega-Sena | 3.099 | 15/12/2026 | `f88207b42cdb9d87a7d65d186b5bfaa78942a74c57f6b238dea4cec3b82b88c4` |
| +Milionária | 417 | 18/12/2026 | `03149616518f01c7ebea3c179b2723559565bd0acf9cbeabbb02798aa90bd94b` |
| Quina | 7.192 | 21/12/2026 | `573e642526b6ddb6ab178d5f2d4f83b4bda82cd723aac09376de30e53d0457ba` |

O estudo confere os três hashes e para se algum for diferente. No programa, o conjunto usa o histórico sincronizado da pessoa e a data de corte escolhida por ela.

## Medidas

`n` é a quantidade de concursos, em ordem. `c` é a quantidade com data até o corte. O conjunto exige `c ≥ 104` e `n − c ≥ 20`. `N` é a quantidade de dezenas da modalidade.

**Pontuação das dezenas.** As dezenas são ordenadas pela contagem no treino, da maior para a menor, com empate pela menor dezena. As primeiras `ceil(0,4 N)` dividem 0,7. As `ceil(0,3 N)` seguintes dividem 0,2. As demais dividem 0,1. São as proporções do gerador com pesos do histórico.

**Conta direta.** Dadas a contagem `v` de cada dezena na validação e a pontuação `q`, `z(v, q) = Σ (v − média v)(q − média q) / raiz(Σ (v − média v)² · Σ (q − média q)² / (N − 1))`. É a posição da soma observada entre todas as trocas de dezena. Vale 0 se um dos fatores for nulo.

| Medida | Concursos | Extremo quando |
|---|---|---|
| Frequência | todos | qui-quadrado das dezenas alto, com a correção de sorteio sem reposição de `fairnessTests.ts` |
| Sequência | todos | módulo da estatística t da correlação entre somas seguidas alto |
| Intervalos | todos | maior módulo de `zScore` entre as dezenas, de `gapTest`, alto |
| Pesos no corte | treino até o corte, validação depois | módulo de `z` alto |
| Estratégias | treino até o corte, validação depois | maior módulo de `z` entre seis estratégias alto |
| Pesos refeitos | todos depois do 104º | módulo do `z` acumulado alto |
| Trevos, só na +Milionária | todos | qui-quadrado dos trevos alto, com a mesma correção |

- **Estratégias:** mais frequentes, menos frequentes, maior distância, faixa de soma, pares e ímpares equilibrados e sem consecutivas, de `strategyBenchmark.ts`. Nas duas primeiras, a pontuação é a chance de a dezena entrar no jogo. Nas outras, é a fração em 3.000 jogos sorteados com a semente do conjunto. A estratégia com pesos já é a medida "pesos no corte", e o sorteio uniforme é a referência.
- **Pesos refeitos:** depois do 104º, os concursos são divididos em blocos seguidos de 104 (Mega-Sena e Quina) ou 26 (+Milionária). O último pode ser menor. Cada bloco é avaliado com a pontuação de todos os concursos anteriores a ele. O acumulado é `Σ z_b · raiz(t_b) / raiz(Σ t_b)`, com `t_b` concursos no bloco.

## Resultado único

1. São gerados 4.999 históricos honestos com os mesmos `n` e `c`, e as mesmas medidas são calculadas em cada um.
2. O observado entra no grupo, que fica com 5.000 históricos. Em cada medida, o valor p de um histórico é a fração do grupo com valor igual ou mais extremo.
3. Cada histórico fica com o menor valor p entre as suas medidas. O **resultado único** é a fração do grupo cujo menor valor p é igual ou inferior ao do observado.
4. A **direção** é a fração do grupo com `z` acumulado dos pesos refeitos igual ou maior que o observado, com sinal.

A semente é 20261231. O histórico honesto `i` usa a semente somada a `i`, com `i` de 1 a 4.999.

| Resultado único | Direção | Leitura |
|---|---|---|
| acima de 0,05 | qualquer | Sem sinal |
| até 0,05 | acima de 0,05 | Desvio que os pesos não acompanham |
| até 0,05 | até 0,05 | Sinal no passado |

**Alcance do corte.** Em 200 históricos com 6 dezenas de peso 1,5, é a fração em que a medida "pesos no corte" fica com valor p até 0,05. Abaixo de 50%, a tela avisa que a janela é curta. O alcance não muda a leitura.

Nenhuma leitura muda os jogos. A trava do gerador continua decidida só pela evidência em concursos novos, em [`protocolo-trava.md`](../previsibilidade-v2/protocolo-trava.md).

## Controles exigidos

Rodam só com históricos sintéticos do tamanho dos reais, com o corte "Há 1 ano" e com o corte "Máximo possível" (`c = 104`).

| Controle | Históricos por modalidade e corte | Critério |
|---|---:|---|
| Negativo, resultado único | 10.000 honestos | até 6,0% com valor até 0,05 |
| Negativo, sinal no passado | os mesmos | até 5,0% |
| Positivo, resultado único | 1.000 com 6 dezenas de peso 1,5 | ao menos 80% com valor até 0,05 |
| Positivo, sinal no passado | os mesmos | ao menos 80% na Mega-Sena e na Quina; na +Milionária, só informado |

O limite de 6,0% cobre a variação de usar um único grupo de 4.999 históricos. Os honestos usam a semente somada a 1.000.000 e ao índice. Os com desvio, a semente somada a 2.000.000 e ao índice. As 6 dezenas são sorteadas em cada histórico.

A falha de qualquer critério impede o estudo e a publicação da tela.

## Estudo

Depois dos controles, o conjunto roda uma vez em cada modalidade sobre o histórico embutido, com o corte "Máximo possível". Para as três juntas, o limite de 5% vira 1,67% em cada uma. O resultado é publicado nesta pasta também se for consistente com o acaso.

## O que já se sabia

- Ensaios com dezenas sintéticas, em históricos do tamanho dos reais, definiram as medidas, o tamanho dos blocos e o critério do menor valor p. O sorteio real não entrou neles.
- Os estudos de [previsibilidade](../previsibilidade-v2/resultado.md) acharam dezenas desiguais na Mega-Sena a partir do concurso 1.532. Um desvio na Mega-Sena pode refletir isso e não seria uma segunda evidência.
- O [teste contra o acaso](../teste-contra-o-acaso/resultado.md) deu 0,053 na Mega-Sena e 0,645 na Quina.

## Ajustes proibidos

Medidas, blocos, semente, quantidade de históricos e limites não mudam depois deste registro. Qualquer mudança vira versão 2, com novos controles.

Quem testa várias datas de corte aumenta a chance de um alarme por sorte. A tela informa isso.
