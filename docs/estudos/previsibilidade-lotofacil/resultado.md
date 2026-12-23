# Lotofácil no laboratório: resultado

**Nenhuma das 49 regras de previsão superou o acaso. As dezenas, porém, saíram de forma mais desigual do que o acaso explica nos concursos 967 a 3.379. É uma hipótese a confirmar com concursos novos, não uma vantagem de jogo.**

Protocolo: [protocolo.md](protocolo.md), publicado no commit `9d9046b`, antes do download. Histórico de terceiros, concursos 1 a 3.861 (29/09/2003 a 22/12/2026), sem falhas nem exclusões. Números completos em [resultados.json](resultados.json).

## H1: escolher dezenas pelo passado. Não demonstrada

| Medida | Observado | Exigido ou esperado ao acaso |
|---|---:|---:|
| Evidência E final | praticamente 0 | 60 |
| Maior E em algum momento | 18,6 | 60 |
| Probabilidade dada ao resultado, contra o acaso | −1,88% por concurso | +1% |
| Acertos do bilhete preferido pelas regras | 9,036 ± 0,040 | 9 |

## H2: prever o comportamento agregado. Sustentada

| Medida | Previsto | Observado |
|---|---:|---:|
| Soma entre 172 e 218 | 80,4% | 81,0% |
| Soma entre 160 e 230 | 95,2% | 96,0% |

A quantidade de pares (p = 0,91) e a repetição do concurso anterior (p = 0,25) seguem a distribuição teórica. Isso não ajuda a escolher um bilhete.

## H3: desvio por período. Sustentada

O trecho mais desigual vai do concurso 967 ao 3.379. Corrigido pelos 36 trechos comparados, p = 0,0005, para um limite de 0,033. Com 30.000 históricos simulados em vez de 4.000, p fica perto de 0,00003.

### O que se sabe do desvio (exploratório, [desvio.py](desvio.py))

- **Dezenas.** Ao acaso, cada uma sairia em 60% dos concursos. A 20 saiu em 62,3%, a 25 em 62,1% e a 10 em 62,0%. A 16 saiu em 57,3% e a 8 em 58,1%.
- **Persistência.** As favorecidas na primeira metade do histórico tenderam a continuar na segunda (correlação 0,46, p = 0,02).
- **Trecho recente.** Nos 482 concursos depois do 3.379, não há desvio visível (p = 0,92), e o modelo ajustado até ali foi pior que o acaso. São poucos concursos para saber se o desvio acabou.
- **Período.** O trecho começa em outubro de 2013. O desvio da Mega-Sena no estudo anterior começa em setembro de 2013. As duas datas vêm da divisão de cada histórico em oitavos, então a coincidência pode ser só da divisão. Ela não foi testada.
- **Tamanho.** O melhor bilhete ajustado na primeira metade fez 9,073 ± 0,055 acertos na segunda, contra 9 ao acaso. No cenário mais otimista, a chance de 15 acertos passaria de 1 em 3,27 milhões para cerca de 1 em 2,5 milhões. Este estudo não calculou retorno financeiro.

### Por que H1 e H3 não se contradizem

H3 pergunta se houve desigualdade. H1 pergunta se as regras, com os pesos fixados antes, a aproveitariam. Os pesos de H1 são fortes demais para um desvio deste tamanho: nos controles, H1 não detectou nenhum caso com peso 1,1, e H3 detectou todos.

### Explicações possíveis

Acaso, erro nos dados de terceiros e pequena diferença física entre bolas ou globos continuam possíveis. A probabilidade do acaso é baixa pelo critério registrado, mas o estudo não separa as outras duas. Na fonte, a ordem do sorteio e a lista ordenada coincidem nos 3.861 concursos. Não houve conferência com segunda fonte nem com a Caixa.

**Atualização de 23/12/2026.** Os 2.413 concursos do trecho com desvio (967 a 3.379) foram conferidos depois com o portal da Caixa e são idênticos em dezenas e datas (SHA-256 `8ca09e2c3f64e69def2a874c6e392a8ccdc7822466f0fca5175e96e3a8e81e82`, no formato de `web/src/engine/provenance/officialCheckRecord.ts`). Erro de transcrição está descartado nesse trecho. Acaso e diferença física continuam possíveis, e a hipótese segue sem confirmação. Os demais concursos não foram conferidos.

## Confirmação

O modelo foi congelado em [protocolo-confirmacao.md](protocolo-confirmacao.md) antes do concurso 3.862. A chance de confirmá-lo é de 58% em 2.000 concursos, se o desvio tiver o tamanho estimado. Até lá, a Lotofácil continua fora do aplicativo.

## Controles

Históricos simulados de 3.500 concursos ([controles.json](controles.json)), rodados antes do download:

| Situação | H1 | H3 |
|---|---:|---:|
| Sem desvio, alarmes em 100 | 0 (máximo 5) | 5 (máximo 8) |
| 5 dezenas com peso 1,05 | 0% | 40% |
| 5 dezenas com peso 1,1 | 0% | 100% |
| 5 dezenas com peso 1,25 | 100% | 100% |

**Correção após o registro.** A primeira execução dos controles falhou ao gravar a saída, por um tipo numérico que o JSON não aceita. A correção não alterou nenhum cálculo e foi feita antes do download.

## Reproduzir

```sh
cd docs/estudos/previsibilidade-lotofacil   # requer numpy e scipy
python3 -B -m unittest test_lotofacil
python3 -B lotofacil.py --controles
python3 -B lotofacil.py
python3 -B desvio.py
python3 -B confirmar.py --poder
```
