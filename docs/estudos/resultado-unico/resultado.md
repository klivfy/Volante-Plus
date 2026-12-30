# Resultado único do backtesting: resultado

Executado uma única vez em 30/12/2026, conforme o [protocolo](protocolo.md) (commit `76bff93`), depois dos controles (commit `3b13b92`). Números completos em [`controles.json`](controles.json) e [`resultados.json`](resultados.json).

## Conclusão

- **Mega-Sena:** sinal no passado. O resultado único foi 0,0150, abaixo do limite de 0,0167 para as três modalidades juntas.
- **+Milionária e Quina:** sem sinal.

O sinal da Mega-Sena **não confirma vantagem e não muda os jogos**, por três motivos:

1. O histórico é o mesmo em que os estudos de [previsibilidade](../previsibilidade-v2/resultado.md) já tinham achado dezenas desiguais. É o mesmo desvio visto por outro teste, não uma segunda evidência.
2. A margem é pequena. Com 4.999 históricos simulados, um valor de 0,0150 tem erro de cerca de 0,0017 e pode estar dos dois lados do limite.
3. A leitura vem quase só da frequência das dezenas (0,0026). Os pesos medidos em um corte único não acompanharam o desvio (0,2898), e as estratégias da Análise Avançada também não (0,5166).

A trava do gerador continua dependendo de concursos novos, em [`protocolo-trava.md`](../previsibilidade-v2/protocolo-trava.md).

## Valores p

Corte "Máximo possível", com 104 concursos de treino.

| Medida | Mega-Sena | +Milionária | Quina |
|---|---:|---:|---:|
| Frequência | 0,0026 | 0,1052 | 0,0408 |
| Sequência | 0,2018 | 0,8614 | 0,1660 |
| Intervalos | 0,0410 | 0,3764 | 0,3194 |
| Pesos no corte | 0,2898 | 0,5698 | 0,2158 |
| Estratégias | 0,5166 | 0,8170 | 0,3918 |
| Pesos refeitos | 0,0494 | 0,4318 | 0,0696 |
| Trevos | não se aplica | 0,8902 | não se aplica |
| **Resultado único** | **0,0150** | **0,4986** | **0,2062** |
| Direção | 0,0276 | 0,2138 | 0,0350 |
| Alcance do corte | 66,0% | 30,5% | 51,0% |

Lidas em separado, três medidas ficariam abaixo de 0,05 na Mega-Sena e uma na Quina. O resultado único desconta a quantidade de testes: na Quina, a frequência de 0,0408 deixa de chamar atenção.

Na +Milionária, o alcance de 30,5% indica janela curta. "Sem sinal" ali quer dizer que o histórico é pequeno para achar um desvio, não que ele foi descartado.

## Controles

Só com históricos sintéticos. Todos os critérios foram cumpridos.

| Modalidade | Corte | Alarme falso (até 6,0%) | Falso sinal (até 5,0%) | Desvio achado (ao menos 80%) | Sinal achado (ao menos 80%) |
|---|---|---:|---:|---:|---:|
| Mega-Sena | Máximo possível | 5,01% | 1,01% | 100% | 100% |
| Mega-Sena | Há 1 ano | 4,96% | 1,00% | 100% | 100% |
| +Milionária | Máximo possível | 4,63% | 1,00% | 94,3% | 79,6% (só informado) |
| +Milionária | Há 1 ano | 4,65% | 1,02% | 94,2% | 79,6% (só informado) |
| Quina | Máximo possível | 5,13% | 1,45% | 100% | 100% |
| Quina | Há 1 ano | 5,53% | 1,48% | 100% | 100% |

## Leituras adotadas onde o protocolo deixava margem

Definidas no código antes da execução, em `web/src/engine/unifiedResult.ts`:

- A ordem é por data e, na mesma data, por concurso.
- Nas estratégias "mais frequentes" e "menos frequentes", a ordem das dezenas é a da contagem no treino, com empate pela menor dezena.
- Cada estratégia que não olha o histórico recomeça da semente do conjunto.
- Os 200 históricos do alcance usam a semente somada a 3.000.000 e ao índice.

## Não repetir

O estudo não roda de novo sobre estes concursos, nem com outra semente, corte ou medida. O roteiro recusa se `resultados.json` já existe.
