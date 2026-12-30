# Rede neural para as dezenas: protocolo, versão 1

Registrado em 30/12/2026, antes de escrever o treino e antes de treinar qualquer rede com o histórico real.

## Pergunta

Uma rede neural que vê só os concursos anteriores dá às dezenas sorteadas mais probabilidade do que o sorteio uniforme?

A versão 2 do estudo de previsibilidade testou 49 regras, inclusive uma regressão logística, e nenhuma superou o acaso ([resultado](../previsibilidade-v2/resultado.md)). O resultado mais provável aqui é o mesmo. A rede só muda os jogos se cumprir o critério abaixo.

## Modalidades

Mega-Sena e Quina, com uma rede para cada. A +Milionária fica fora: tem poucos concursos para treinar.

## Rede

A mesma rede avalia cada dezena, sem saber qual é o número dela. Um desvio fixo por dezena já é julgado pelo [protocolo da trava](../previsibilidade-v2/protocolo-trava.md).

- **Entrada por dezena, 74 valores:** presença em cada um dos 64 concursos anteriores (0 ou 1) e os dez sinais do [protocolo v2](../previsibilidade-v2/protocolo.md), padronizados entre as dezenas do mesmo concurso.
- **Camadas:** 74 para 32, com ReLU; 32 mais a média dessas 32 saídas entre todas as dezenas, 64 para 16, com ReLU; 16 para 1. São 3.457 parâmetros.
- **Saída:** nota `s`, limitada a ±ln(1,25). O peso da dezena é `exp(s)`.
- **Probabilidade de um resultado S:** produto dos pesos das dezenas de S dividido pela soma desse produto sobre todas as combinações, como no protocolo v2.
- **Rede usada:** média das notas, já limitadas, de 5 redes, com as sementes 20261231 a 20261235.

## Treino

- **Dados:** Mega-Sena até o concurso 3.099 (SHA-256 `f88207b42cdb9d87a7d65d186b5bfaa78942a74c57f6b238dea4cec3b82b88c4`) e Quina até o 7.192 (SHA-256 `573e642526b6ddb6ab178d5f2d4f83b4bda82cd723aac09376de30e53d0457ba`), no histórico embutido.
- Os 200 primeiros concursos só servem de entrada. Dos demais, os 15% finais decidem quando parar.
- Perda: menos o logaritmo da probabilidade do resultado. Adam com passo 0,001, decaimento de pesos 0,01 e lotes de 32 concursos.
- No máximo 50 passagens. O treino para após 5 passagens sem melhora no trecho de parada, e vale a melhor rede. A rede inicial, com a última camada zerada, é igual ao sorteio uniforme e também concorre.

Se nenhuma das 5 redes superar o sorteio uniforme no trecho de parada, o resultado é "não demonstrado" e o estudo termina sem contagem.

## Controles, antes do histórico real

Todos em históricos sintéticos com o tamanho de cada modalidade, seguidos de 2.000 concursos novos. A rede é treinada em cada um.

- **Negativo:** 100 históricos uniformes por modalidade. No máximo 5 podem alcançar o limite.
- **Positivo:** 30 históricos por modalidade em que cada dezena do concurso anterior tem peso 1,5. Pelo menos 24 precisam alcançar o limite.
- **Vazamento:** trocar o concurso julgado e os posteriores não pode mudar a nota dada a ele.

Se um controle falhar, a rede pode ser corrigida só com dados sintéticos. A correção vira versão 2 deste protocolo, publicada antes do treino com o histórico real.

## Decisão

- As redes treinadas são publicadas com o SHA-256 dos pesos. **Só contam concursos sorteados depois do dia dessa publicação.**
- A evidência `E` começa em 1. A cada concurso, é multiplicada pela razão entre a probabilidade dada pela rede e a uniforme. A entrada da rede usa todos os concursos anteriores, e os pesos dela não mudam.
- A hipótese é confirmada na modalidade se `E` alcançar 60 em até 2.000 concursos contados. Sob o acaso, a chance é de no máximo 1/60 por modalidade e 3,4% nas duas. Somada à trava já registrada, a chance de algum alarme falso no programa fica em até 8,4%.
- Os concursos entram em ordem, sem exclusões. Lacuna, repetição ou dezena inválida interrompe a conta.
- O gerador só pode usar a rede com a hipótese confirmada **e** todos os concursos contados conferidos com a Caixa.
- Aos 2.000 concursos sem alcançar 60, o resultado é "não demonstrado".

O desempenho no histórico já conhecido é exploratório. Ele não confirma nada e não liga a rede.

## Limites conhecidos

- Desvios pequenos podem não ser detectados em 2.000 concursos.
- A Mega-Sena teve 144 concursos em 2025. Nesse ritmo, 2.000 concursos levam cerca de 14 anos. Uma resposta rápida só viria de um desvio grande.
- Uma GPU mais rápida encurta o treino. Não cria concursos novos nem antecipa a decisão.

## Ajustes proibidos

Depois do treino com o histórico real, nada muda: entrada, camadas, sementes, limite, máximo de concursos e início da contagem. Qualquer mudança vira versão nova, julgada só por concursos ainda não sorteados.
