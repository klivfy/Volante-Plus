# Dá para prever as loterias da Caixa? Resultado da versão 2

**Nenhuma das 49 regras de previsão superou o sorteio uniforme em Mega-Sena, Quina ou +Milionária. A Mega-Sena, porém, mostrou um desvio de frequência desde 2013 que merece confirmação com concursos novos.** O que o modelo prevê bem é o comportamento agregado dos sorteios.

Protocolo: [protocolo.md](protocolo.md), publicado no commit `ad0fe11` antes da execução. Histórico de terceiros, até 27/09/2026 (Mega-Sena e +Milionária) e 22/10/2026 (Quina).

## H1: escolher dezenas pelo passado

| Modalidade | Concursos avaliados | Probabilidade dada ao resultado, contra o acaso | Evidência E (exigido: 60) | H1 |
|---|---:|---:|---:|---|
| Mega-Sena | 2.963 | −1,84% | praticamente 0 | não demonstrada |
| Quina | 7.049 | −2,05% | praticamente 0 | não demonstrada |
| +Milionária | 343 | −0,34% | 0,31 | não demonstrada |

Bilhete com as dezenas que as regras preferiam, em acertos por concurso:

| Urna | Observado | Acaso | Margem de 95% |
|---|---:|---:|---:|
| Mega-Sena | 0,5997 | 0,6000 | ±0,0254 |
| Quina | 0,3107 | 0,3125 | ±0,0124 |
| +Milionária, dezenas | 0,7143 | 0,7200 | ±0,0785 |
| +Milionária, trevos | 0,7055 | 0,6667 | ±0,0587 |

## H2: prever o comportamento agregado

| Modalidade | Soma dentro do intervalo de 80% (previsto / observado) | Soma dentro do intervalo de 95% (previsto / observado) | Pares, p | Repetição do concurso anterior, p |
|---|---:|---:|---:|---:|
| Mega-Sena | 80,7% / 82,0% | 95,2% / 95,8% | 0,20 | 0,08 |
| Quina | 80,4% / 80,9% | 95,1% / 95,2% | 0,55 | 0,90 |
| +Milionária | 80,1% / 78,6% | 95,1% / 93,1% | 0,20 | 0,70 |

Pelo critério do protocolo, H2 é sustentada nas três. A +Milionária fica no limite: 1,996 ponto de diferença no intervalo de 95%, para um máximo de 2. Prever a faixa da soma não ajuda a escolher um bilhete: a faixa contém milhões de combinações, todas com a mesma chance sob o acaso.

## A anomalia da Mega-Sena (exploratória)

O teste de frequência, que o protocolo não usava para decidir, deu p = 0,008 na Mega-Sena. A investigação posterior ([anomalia.py](anomalia.py)) achou o seguinte nos concursos 1.533 a 3.063, de setembro de 2013 em diante:

- p = 0,0003 no trecho. Corrigido pelos 36 trechos examinados, p = 0,008. Corrigido também pelas três modalidades, cerca de 0,024.
- As dezenas favorecidas na primeira parte do trecho tenderam a continuar favorecidas na segunda (correlação 0,39). A dezena 10 saiu 196 vezes entre os concursos 1.532 e 3.063, contra 153 esperadas.
- Quina e +Milionária não têm sinal parecido depois da correção (p = 0,18 nas duas).

Isso **não prova** previsibilidade. O trecho foi escolhido olhando os dados, os arquivos são de terceiros e os concursos 2.798 a 3.063 não foram conferidos com uma segunda fonte. Acaso, erro de dados e pequena diferença física entre bolas continuam possíveis.

**Atualização de 23/12/2026.** Os concursos 1.532 a 3.099 foram conferidos com o portal da Caixa e são idênticos em dezenas e datas. Erro de transcrição nos dados está descartado nesse trecho. A pista continua sem confirmação, com evidência de 3,58 para um limite de 60.

Se fosse real, o tamanho estimado do viés é de cerca de 7% por dezena. No cenário mais otimista, o melhor bilhete passaria de 1 em 50 milhões para cerca de 1 em 31 milhões.

A confirmação está em [protocolo-confirmacao.md](protocolo-confirmacao.md), com modelo congelado e placar em [confirmar.py](confirmar.py). Se o viés existir nesse tamanho, a chance de confirmá-lo é de cerca de 32% com 500 concursos novos, 71% com 1.000 e 91% com 2.000 ([poder.py](poder.py)). A Mega-Sena teve 144 concursos em 2025, então 1.000 concursos levam cerca de sete anos. O tamanho do viés foi estimado no mesmo trecho que gerou a hipótese e tende a estar superestimado.

### Primeira leitura do placar

Em 22/12/2026, depois de congelar o modelo (commit `ada45c4`), foram baixados os 36 concursos de 3.064 a 3.099 (29/09 a 15/12/2026). A fonte é a `loteriascaixa-api`, de terceiros. O portal da Caixa respondeu 403, então falta a conferência oficial. Os 3.063 concursos anteriores da mesma fonte coincidem com o histórico do aplicativo, que veio dela.

A evidência está em **E = 3,58**, para um limiar de 60. **A hipótese não está confirmada nem descartada.** O valor diz que os concursos novos são 3,6 vezes mais prováveis no modelo com desvio do que no acaso. Em simulação, sorteios uniformes chegam a esse valor em 0,9% dos casos no concurso 36. O próprio modelo com desvio chega a ele em só 4,3%, então uma sequência favorável por sorte também entra na conta. O bilhete com as seis dezenas favorecidas teve 0,639 acerto por concurso, contra 0,600 ao acaso.

## Controles, limites e uma correção

- Controle negativo: 1 alarme em 100 históricos uniformes (máximo aceito: 5).
- Sensibilidade com 3.000 concursos e 6 dezenas favorecidas: detecção de 100% com peso 1,5, 23% com 1,25 e 0% com 1,1. A bateria não enxerga vieses pequenos, e por isso não contradiz a anomalia.
- **Correção após a execução.** A primeira versão do diagnóstico de bilhete escolhia as dezenas com pesos já atualizados pelo concurso que ia pontuar. Ela mostrava 0,643 acertos na Mega-Sena, uma vantagem falsa. Em históricos puramente aleatórios, o mesmo erro produzia 0,659. O código foi corrigido e um teste impede a volta do erro. A evidência E, que decide H1, não usava esse cálculo e não mudou.

## Reproduzir

```sh
cd docs/estudos/previsibilidade-v2   # requer numpy e scipy
python3 -B -m unittest test_avaliar
python3 -B avaliar.py --controles
python3 -B avaliar.py
python3 -B anomalia.py
python3 -B poder.py
python3 -B confirmar.py --novos concursos-novos-megasena.json
```
