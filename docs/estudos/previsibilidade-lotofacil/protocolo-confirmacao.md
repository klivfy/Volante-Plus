# Protocolo de confirmação do desvio da Lotofácil, versão 1

Registrado em 23/12/2026, antes do sorteio do concurso 3.862.

**Origem.** H3 de [protocolo.md](protocolo.md) foi sustentada: nos concursos 967 a 3.379, as dezenas saíram de forma mais desigual que o acaso explica. O critério era anterior ao dado, mas o histórico é retrospectivo e vem de uma só fonte.

**Hipótese.** As dezenas favorecidas no histórico até o concurso 3.861 continuam favorecidas depois dele.

**Modelo congelado.** Pesos da função `modelo` de `desvio.py` sobre os concursos 1 a 3.861, gravados em `pesos-congelados.json`. Usa todo o histórico, e não só o trecho 967 a 3.379, para não depender de um trecho escolhido pelo resultado. O SHA-256 do histórico está em `confirmar.py`.

**Dados.** Todos os concursos a partir do 3.862, em ordem, sem exclusões. Lacuna, repetição ou dezena inválida interrompe a conta.

**Decisão.** `E` começa em 1 e, a cada concurso, é multiplicada pela razão entre a probabilidade do modelo e a uniforme. A hipótese é confirmada se `E` alcançar 60 em qualquer momento até 2.000 concursos novos. Sob o acaso, a chance disso é de no máximo 1/60. Sem alcançar, fica como não confirmada.

**Chance de confirmar** (`confirmar.py --poder`, 400 simulações por linha):

| Tamanho real do desvio | 500 concursos | 1.000 | 2.000 |
|---|---:|---:|---:|
| igual ao estimado | 10% | 30% | 58% |
| metade do estimado | 0,3% | 0,8% | 3% |

Não alcançar 60, portanto, não prova que o desvio não existe.

**Consequência.** A Lotofácil continua fora do aplicativo. Confirmação exige também a conferência das dezenas em fonte oficial. Pesos, limite, início e máximo não mudam depois deste registro.
