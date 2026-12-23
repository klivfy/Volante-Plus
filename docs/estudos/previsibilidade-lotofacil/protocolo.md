# Protocolo de previsibilidade da Lotofácil, versão 1

Registrado em 23/12/2026, em commit anterior ao download do histórico da Lotofácil por este repositório. O histórico é público, então outras pessoas já o analisaram. Neste projeto, ninguém calculou nada com ele antes deste registro.

A Lotofácil sorteia 15 dezenas de 25. Ela entra só no laboratório: não aparece no gerador nem em nenhuma tela do aplicativo.

## Hipóteses

- **H1 (seleção de dezenas).** Alguma das 49 regras baseadas só no passado dá ao resultado que sai mais probabilidade que o sorteio uniforme.
- **H2 (previsão agregada).** A distribuição teórica prevê, com calibração verificável, a soma das dezenas, a quantidade de pares e a repetição do concurso anterior.
- **H3 (desvio por período).** Em algum trecho do histórico, as dezenas saíram de forma mais desigual que o acaso explica. É a pergunta que gerou a pista da Mega-Sena, aqui registrada antes do dado.

## Método

O código das regras é o de `../previsibilidade-v2/avaliar.py` e `anomalia.py`, sem alteração: mesmos sinais, betas, passo e aquecimento de 100 concursos. Muda só a urna, para 15 de 25.

- **H1** é sustentada se a evidência final `E` for >= 60 **e** o ganho médio for >= log2(1,01) bit por concurso. Sob o acaso, a chance de alcançar 60 é de no máximo 1/60.
- **H2** é sustentada se a cobertura dos intervalos de 80% e 95% da soma ficar a até 2 pontos da nominal **e** nenhum dos dois qui-quadrados (pares e repetição) tiver p < 0,05/2.
- **H3** é sustentada se p <= 1/30, já corrigido pelos 36 trechos contíguos de oitavos do histórico. A correção compara o menor p observado com o de 4.000 históricos uniformes do mesmo tamanho, sorteados concurso a concurso.

H1 e H3 juntas têm no máximo 5% de chance de alarme falso (1/60 + 1/30).

## Controles (rodam antes do dado real)

Históricos simulados de 3.500 concursos.

- **Negativo:** em 100 históricos uniformes, no máximo 5 podem alcançar `E >= 60` em algum momento e no máximo 8 podem sustentar H3.
- **Positivo e sensibilidade:** 5 dezenas fixas com peso 1,05, 1,1 e 1,25, 30 réplicas cada. Com 1,25, H1 e H3 precisam detectar em pelo menos 80% das réplicas.

Falha em um controle suspende a interpretação da hipótese correspondente.

## Dados

Fonte: `https://loteriascaixa-api.herokuapp.com/api/lotofacil`, de terceiros. Entram todos os concursos disponíveis no momento do download, do 1 em diante, em ordem. Registro sem 15 dezenas distintas de 1 a 25, repetido ou com data inválida é excluído e listado no resultado. Se faltarem ou forem excluídos mais de 1% dos concursos, a análise não roda. O arquivo e o SHA-256 ficam nesta pasta.

## Consequências

- Se H1 ou H3 for sustentada, o achado vira hipótese. A confirmação exige modelo congelado em protocolo próprio, concursos sorteados depois dele e conferência em fonte oficial.
- Se nenhuma for sustentada, o resultado é "não demonstrado", com a sensibilidade medida nos controles ao lado.
- Em qualquer caso, o aplicativo não muda.

## Ajustes proibidos

Regras, limiares, trechos e critérios de exclusão não mudam depois do registro. Correção de erro de código é permitida, anotada no resultado com o valor anterior e o novo. Qualquer outra mudança vira versão 2, julgada só em concursos novos.
