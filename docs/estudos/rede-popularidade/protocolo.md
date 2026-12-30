# Rede neural para a popularidade: protocolo

Escrito em 30/12/2026, antes de baixar os dados e de treinar qualquer rede.

## Pergunta

Uma rede pequena que enxergue combinações de dezenas (sequências, linhas e
colunas do volante) prevê o número de ganhadores melhor que o modelo atual, com
um peso por dezena (M2 de `../popularidade-brasil/`)? Isso **não** muda a chance
de acertar.

## O que já foi visto

O estudo de 23/12/2026 avaliou o M2 nos últimos 30% dos concursos, até o 3.099
da Mega-Sena e o 7.193 da Quina. O trecho de teste daqui se sobrepõe àquele.
Nenhum resíduo do M2 foi examinado por estrutura do jogo sorteado. Por causa da
sobreposição, o teste histórico não basta para trocar o modelo (ver critério 4).

## Dados

`loteriascaixa-api`, Mega-Sena e Quina, até os concursos 3.099 e 7.193. Concursos
desde 24/05/2015, com o **preço oficial por data** (tabela de `complementar.py`),
arrecadação e ganhadores da faixa principal (quadra e terno) maiores que zero.
Especiais ficam fora, pela mesma regra do estudo anterior. Treino: primeiros 70%.
Teste: últimos 30%, usados uma vez. `y = log(ganhadores / (apostas × p))`.

## Modelos

- **M2:** ridge com um peso por dezena, penalidade escolhida por 5 blocos
  cronológicos do treino.
- **Rede:** previsão do M2 mais uma correção `f(x)`, treinada sobre os resíduos do
  M2 no treino. `x` tem 13 medidas do jogo sorteado: soma dos pesos do M2; pares
  consecutivos; maior sequência; maior número de dezenas na mesma linha e na mesma
  coluna do volante (10 colunas); linhas distintas; colunas distintas; dezenas até
  31; dezenas até 12; dezenas pares; soma das dezenas; amplitude; progressão
  aritmética (sim ou não). Uma camada de 16 neurônios `tanh`, perda quadrática,
  Adam com taxa 0,01 por 600 passos com o lote inteiro. Decaimento de pesos
  escolhido entre 0,01, 0,03, 0,1, 0,3 e 1 pelos mesmos 5 blocos. Média de 5
  sementes: 20261230 a 20261234.

Nenhuma outra arquitetura, medida ou semente é tentada depois de ver o teste.

## Critérios

1. **Ganho.** No teste, `R²(rede) − R²(M2) ≥ 0,02`, e a troca de sinal das
   diferenças de erro quadrático por concurso (10.000 vezes, unilateral) dá
   p < 0,01. Vale se passar na Mega-Sena **e** na Quina. `R²` contra a média do
   treino.
2. **Controle negativo.** 100 vezes: as 12 medidas de estrutura (todas menos a
   soma dos pesos) são embaralhadas entre concursos antes do ajuste. Nenhuma das
   vezes pode passar no critério 1.
3. **Controle positivo.** Soma-se a `y` uma preferência sintética de 0,3 desvio
   padrão do `y` do treino por desvio padrão do número de pares consecutivos. A
   rede tem de passar no critério 1. Se não passar, o teste não tem força e o
   resultado é inconclusivo.
4. **Concursos novos.** Com 1 a 3 atendidos, a rede ainda precisa de
   `R²(rede) − R²(M2) > 0` em 150 concursos de cada modalidade posteriores ao
   3.099 e ao 7.193, com a rede já publicada e sem novo ajuste. Só então ela pode
   substituir o M2.

## Se não passar

O M2 continua. A etapa 4 (busca de lotes na placa de vídeo) passa a usar o M2.
