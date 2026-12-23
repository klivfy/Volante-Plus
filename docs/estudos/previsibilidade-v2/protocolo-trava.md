# Protocolo da trava do gerador, versão 1

Registrado em 22/12/2026. Define quando o gerador da web poderá usar pesos históricos. O critério executável está em `web/src/engine/evidence/`. No registro, o aplicativo ainda não o consultava. A partir da implementação, o gerador só lê os pesos por `confirmedWeights`, em `prospectiveEvidence.ts`.

## Por que trocar a trava atual

A trava atual compara, nos 25% finais do histórico, quantos concursos premiaram o lote com pesos e o lote comum. Em simulação, ela detectou 2 de 732 históricos da Mega-Sena com 6 dezenas de peso 1,5 (lotes de 4 jogos). Como é refeita a cada concurso e a cada tamanho de lote, também ligou ao menos uma vez em 11 de 64 históricos honestos da +Milionária ao longo de 500 concursos.

## Hipótese e modelos congelados

Em cada modalidade, a hipótese é que os pesos congelados dão mais probabilidade aos resultados futuros que o sorteio uniforme.

| Modalidade | Pesos | Ajuste | Contagem |
|---|---|---|---|
| Mega-Sena | função `pesos` de `anomalia.py` | concursos 1.532 a 3.063 | a partir do 3.064, como em `protocolo-confirmacao.md` |
| +Milionária | função `fittedWeights` do gerador | concursos 1 a 417 | posteriores ao 417, sorteados depois de 22/12/2026 |
| Quina | função `fittedWeights` do gerador | concursos 1 a 7.192 | posteriores ao 7.192, sorteados depois de 22/12/2026 |

Os concursos 3.064 a 3.099 da Mega-Sena já eram conhecidos neste registro, com evidência de 3,58. O modelo que os julga foi congelado antes de o repositório os ter. Na Quina e na +Milionária, concurso sorteado no próprio dia 22/12/2026 não conta.

## Estatística e decisão

- A probabilidade de um resultado é o produto dos pesos dos rótulos sorteados dividido pela soma desse produto sobre todas as combinações. Na +Milionária, multiplicam-se as probabilidades das dezenas e dos trevos.
- A evidência `E` começa em 1 e, a cada concurso, é multiplicada pela razão entre essa probabilidade e a uniforme.
- A hipótese é confirmada em uma modalidade se `E` alcançar 60 em qualquer momento até 2.000 concursos contados. Sob o acaso, a chance é de no máximo 1/60 por modalidade e 5% nas três juntas (desigualdade de Ville).
- Aos 2.000 concursos sem alcançar 60, a hipótese fica não confirmada e a contagem termina.
- Os concursos entram em ordem, sem exclusões. Lacuna, repetição ou dezena inválida interrompe a conta.
- O gerador só pode usar os pesos com a hipótese confirmada **e** as dezenas de todos os concursos contados conferidas em fonte oficial. Os pesos usados são os congelados.

## Controles exigidos antes de ligar a trava ao gerador

- **Negativo:** no máximo 5 de 100 históricos uniformes chegam a 60.
- **Positivo:** pelo menos 80% dos históricos da Mega-Sena com 6 dezenas de peso 1,5 chegam a 60 em até 2.000 concursos novos, com pesos ajustados só no trecho anterior.

Falha em um controle suspende a troca.

Resultado em 23/12/2026, com 2.000 concursos por histórico: no negativo, chegaram a 60 1 de 100 históricos na Mega-Sena, 2 de 100 na Quina e 2 de 100 na +Milionária. No positivo, 50 de 50. Os dois controles rodam em `prospectiveEvidence.test.ts`.

## Ajustes proibidos

Pesos, limite, máximo de concursos e início da contagem não mudam depois do registro. Se a conferência corrigir um concurso usado no ajuste, os pesos continuam os mesmos e a correção é anotada aqui. Qualquer outra mudança vira versão 2, julgada só por concursos ainda não sorteados.

## Android e Windows

Desde 23/12/2026, os dois aplicativos seguem este protocolo pela cópia em `shared/.../domain/evidence/`. Antes, o gerador deles usava a frequência medida no histórico sem exigir confirmação. Critério, pesos congelados e cálculo são comparados com os da web pelo teste dourado. O protocolo e a contagem não mudaram.

## Conferência oficial

Em 23/12/2026, os concursos 3.064 a 3.099 da Mega-Sena, os únicos já contados, foram conferidos com o portal da Caixa. Dezenas e datas são idênticas, e a evidência continua em 3,58. O registro está em `web/src/data/officialCheck/caixa.json`.
