# Popularidade das dezenas no Brasil: protocolo

Escrito em 23/12/2026, antes de baixar o histórico de ganhadores e arrecadação.
Dado visto até aqui: só o último concurso de cada modalidade (3.099 da
Mega-Sena, 417 da +Milionária, 7.193 da Quina), para conferir os campos da API.

## Pergunta

O número de ganhadores e a arrecadação de cada concurso revelam quais dezenas
são mais apostadas? Se sim, dá para estimar, fora da amostra, quais jogos
dividem o prêmio com menos gente. Isso **não** muda a chance de acertar.

## Dados

`loteriascaixa-api` (espelho de terceiros), Mega-Sena e Quina. Entram concursos
com arrecadação maior que zero. A +Milionária é só descritiva (amostra pequena).

- Faixa principal: quadra (Mega-Sena) e terno (Quina).
- Razão `r = ganhadores / (arrecadação / preço × p)`, com `p` exato da faixa.
- Preço inferido: mediana móvel centrada de 31 concursos de
  `arrecadação × p / ganhadores`, arredondada a R$ 0,25.
- Especiais (campo `concursoEspecial` ou arrecadação de 5 vezes ou mais a
  mediana móvel de 21) ficam fora do ajuste e são relatados à parte.

## Modelos

- M0: média do treino.
- M1: `unpopularityPenalty` do app, com inclinação ajustada no treino.
- M2: `log r = a + Σ θ[dezena sorteada]`, ridge, com penalidade escolhida por
  validação em 5 blocos cronológicos dentro do treino.

Treino: primeiros 70% dos concursos. Teste: últimos 30%, usados uma vez.

## Critérios

1. **Principal.** M2 é útil se o R² no teste (contra M0) for positivo e a
   permutação das previsões entre concursos do teste (10.000 vezes) der
   p < 0,01, na Mega-Sena **e** na Quina.
2. M2 substitui M1 se o R² no teste for maior nas duas.
3. **Confirmação na faixa máxima.** Com `q = q0 × exp(c × Σθ)` e `c` teórico
   (6/4 na Mega-Sena, 5/3 na Quina), a verossimilhança de Poisson dos ganhadores
   da faixa máxima no teste supera a de `c = 0`, com p < 0,05 por permutação.
4. Controle negativo: dezenas embaralhadas entre concursos antes do ajuste não
   passam no critério 1. Controle positivo: preferência sintética injetada passa.

## Demanda

Previsão da arrecadação do concurso seguinte a partir do prêmio estimado
divulgado no concurso anterior, do dia da semana e da arrecadação ordinária
recente. Mesmo corte de 70/30. Referência: repetir a arrecadação do concurso
anterior, que é o que o Android usa. Métrica: erro absoluto percentual mediano.

## O que não se pode concluir

Nada aqui prevê dezenas sorteadas. O resultado vem de uma só fonte e de um
modelo aditivo; padrões como sequências e desenhos no volante não são medidos.
