# Popularidade das dezenas no Brasil: resultado

Protocolo publicado no commit `12f6860`, antes do download. Dados até os
concursos 3.099 (Mega-Sena) e 7.193 (Quina). Fonte única: `loteriascaixa-api`.

**Conclusão.** As dezenas sorteadas não são previsíveis, mas a divisão do prêmio
é. Um modelo com um peso por dezena, ajustado no passado, antecipa quantas
pessoas acertam em concursos que ele não viu. Os critérios 1 a 4 foram atendidos.

| Medida no teste | Mega-Sena (quadra) | Quina (terno) |
|---|---|---|
| Concursos de treino / teste | 1.405 / 603 | 3.584 / 1.537 |
| R² do modelo por dezena (M2) | 0,53 | 0,73 |
| R² da heurística do app (M1) | 0,41 | 0,39 |
| p por permutação (M2) | 0,0001 | 0,0001 |
| Maior R² em 200 controles embaralhados | 0,007 | 0,002 |
| Faixa máxima: p por permutação | 0,020 | 0,013 |
| Faixa máxima: expoente teórico / estimado | 1,50 / 0,85 | 1,67 / 0,96 |

- Mais apostadas (Mega-Sena): 3, 5, 13, 7, 29, 10. Menos: 50, 41, 30, 31, 52, 60.
- Mais apostadas (Quina): 13, 5, 19, 10, 3, 4. Menos: 61, 70, 60, 41, 50, 62.
- No quinto de concursos com dezenas menos populares, a quadra pagou 34% acima
  da mediana recente e o terno da Quina, 26%. No mais popular, os dois pagaram 28%
  abaixo (`complementar.json`).
- O expoente da faixa máxima é impreciso (114 e 293 ganhadores no teste) e fica
  abaixo do teórico. Use os dois valores como faixa, não o maior.

## Demanda

Erro mediano na arrecadação do concurso seguinte, contra repetir a do anterior:
Mega-Sena 15% contra 19%, Quina 9,7% contra 10,2%. O ganho maior é no percentil
90: 34% contra 87% e 33% contra 50%. **Na +Milionária o modelo perde** (13%
contra 10%) e não deve ser usado. Especiais ficaram de fora.

## Feito depois de ver o resultado

- Com o preço oficial no lugar do inferido, o R² sobe para 0,73 e 0,78 (1.378 e
  3.385 concursos, desde 2015). O preço inferido só acrescentava ruído.
- Nos especiais, fora do ajuste, a correlação entre previsto e observado (em log)
  é 0,66 em 22 concursos da Mega-Sena e 0,81 em 17 da Quina. Parte deles é
  anterior ao fim do treino.
- Contas da Mega da Virada em `complementar.py`, com 509 milhões de apostas (as
  do concurso 2.955) e prêmio de R$ 1 bilhão.
- **Correção de 23/12/2026.** A primeira versão dessas contas dava à quina e à
  quadra 28% do prêmio, a divisão dos concursos comuns. Na Virada são 5% para cada
  uma, e a quina paga 30% de imposto; o concurso 2.955 confirma. O retorno de um
  jogo comum cai de 44% para 36% do valor apostado, e o dos 10% menos disputados,
  de 59% a 69% para 48% a 58%. O prêmio de quem acerta a sena não muda.

## Limites

Não muda a chance de acertar, e o retorno esperado segue abaixo do preço na faixa
conferida. Para o 1% de jogos menos disputados quase não há concursos no teste, e
extrapolar o expoente teórico chegaria a anunciar ganho esperado na Virada. O app
para a popularidade no limite dessa faixa. Uma só
fonte. O modelo é aditivo: não mede sequências nem desenhos no volante. O hábito
dos apostadores pode mudar, inclusive por causa de quem divulgar estes pesos.

## Reproduzir

Baixar `/api/megasena`, `/api/quina` e `/api/maismilionaria` em uma pasta e rodar
`python3 popularidade.py <pasta>` e `python3 complementar.py <pasta>` (só numpy).
