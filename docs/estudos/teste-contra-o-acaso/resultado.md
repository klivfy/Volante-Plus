# Resultado do teste contra o acaso, versão 1

Executado uma vez em 30/12/2026, no commit `f7b13a5`, conforme o [protocolo](protocolo.md). Os números completos estão em [`resultados.json`](resultados.json), e os três testes exigidos antes da execução, em [`controles.json`](controles.json).

**Nas duas modalidades, os pesos do histórico não se distinguiram do acaso.** Este é um diagnóstico sobre concursos já vistos em estudos anteriores.

| Medida | Mega-Sena | Quina |
|---|---:|---:|
| Concursos de treino | 2.324, até 05/12/2020 | 5.394, até 19/10/2020 |
| Concursos de validação | 775 (2.325 a 3.099) | 1.798 (5.395 a 7.192) |
| Acertos por jogo com os pesos do histórico | 0,6160 | 0,3125 |
| Média com os pesos trocados | 0,6000 | 0,3104 |
| Desvio padrão com os pesos trocados | 0,0082 | 0,0044 |
| Valor p | 0,053 | 0,645 |
| Margem da simulação, 95% | 0,050 a 0,056 | 0,638 a 0,652 |
| Limite | 0,025 | 0,025 |
| Resultado | Consistente com o acaso | Consistente com o acaso |

## Leitura complementar

A taxa de apostas premiadas não entra na decisão.

| Medida | Mega-Sena | Quina |
|---|---:|---:|
| Apostas premiadas | 2 em 3.875 | 282 em 8.990 |
| Taxa com os pesos do histórico | 0,052% | 3,14% |
| Taxa média com os pesos trocados | 0,043% | 2,89% |
| Valor p | 1,000 | 0,132 |

## O que isto diz e o que não diz

- O valor da Mega-Sena ficou perto do limite, mas não o alcançou. O protocolo já registrava que um valor baixo ali pode refletir o desvio de frequência dos concursos 1.533 a 3.063, achado no estudo de [previsibilidade](../previsibilidade-v2/resultado.md). Não é uma segunda evidência.
- Um resultado consistente com o acaso não prova que o sorteio é uniforme. Um desvio de 7% por dezena passaria sem alarme em cerca de 3 de cada 4 casos.
- Mais repetições só estreitariam a margem do valor p, que já não inclui o limite. Não mudariam a decisão.
- Nada muda no gerador. A trava continua decidida só pela evidência em concursos novos.
