# Protocolo de previsibilidade, versão 2

Definido em 22/12/2026, antes de executar este avaliador sobre qualquer histórico real. O acervo já serviu a estudos anteriores, incluindo a versão 1 (`../previsibilidade/`). A análise retrospectiva é, portanto, exploratória. A confirmação exige concursos que nenhum estudo viu.

## Perguntas

- **H1 (seleção de dezenas).** Alguma regra baseada só no passado atribui ao resultado que sai mais probabilidade que o sorteio uniforme?
- **H2 (previsão agregada).** A distribuição teórica prevê, com calibração verificável, a soma das dezenas, a quantidade de pares e a repetição de dezenas do concurso anterior?

## Modelo

Cada especialista dá a cada dezena um peso `w_i = exp(beta * z_i)`, em que `z` é um sinal padronizado calculado apenas com concursos anteriores. A probabilidade de uma combinação S é `prod(w_i, i em S) / e_K(w)`, com `e_K` o polinômio simétrico elementar. É uma distribuição exata sobre todas as combinações.

Sinais (10): frequência total; frequência nos últimos 10, 50 e 200 concursos; frequência com decaimento de meia-vida 20 e 100; atraso; presença no concurso anterior; vizinhança do concurso anterior; transição (frequência com que a dezena seguiu as dezenas do concurso anterior). Cada um com beta em {+0,10, −0,10, +0,25, −0,25}. Sinais de calendário (2): frequência no mesmo dia da semana e no mesmo mês, com os mesmos betas. Um especialista adicional é uma regressão logística sobre os dez primeiros sinais, atualizada concurso a concurso (passo 0,002). Total: 49 especialistas, peso inicial igual.

Os 100 primeiros concursos de cada modalidade (50 na +Milionária) são aquecimento e não pontuam.

## Estatística e decisão

- Evidência `E`: média, entre especialistas, do produto das razões `Q/U` de cada concurso. Sob H0, `E` é um martingal não negativo com início 1; por Ville, `P(max E >= 60) <= 1/60`. Nas três modalidades, no máximo 5%.
- Na +Milionária, `E` é a média das evidências das urnas de dezenas e de trevos.
- **H1 é sustentada** em uma modalidade somente se `E` final >= 60 **e** o ganho médio for >= log2(1,01) bit por concurso. Caso contrário o resultado é "não demonstrado".
- Por família de sinal, o limiar é 60 × 13. São diagnósticos.
- Diagnóstico legível: acertos do bilhete com as K dezenas de maior probabilidade, contra `K²/N`.

## H2

Para cada concurso: intervalo de 80% e de 95% da soma, pela distribuição exata, e a fração de concursos dentro dele; qui-quadrado da quantidade de pares e da repetição do concurso anterior contra a hipergeométrica. H2 é sustentada se a cobertura observada ficar a até 2 pontos da nominal da própria distribuição e nenhum qui-quadrado tiver p < 0,05/6.

## Controles (rodam antes do dado real)

- **Negativo:** 100 históricos uniformes de 1.000 concursos (6 de 60). No máximo 5 podem chegar a `E >= 60`.
- **Positivo e sensibilidade:** históricos de 3.000 concursos em que 6 dezenas fixas têm peso 1,1, 1,25 e 1,5 (30 réplicas cada). Com 1,5 o instrumento precisa detectar em pelo menos 80% das réplicas. Falha suspende a interpretação.

## Dados

Histórico embutido em `web/src/data/history/`, procedência de terceiros. SHA-256 de cada arquivo vai no resultado. Uma confirmação futura usa apenas concursos posteriores a 27/09/2026 (Mega-Sena e +Milionária) e 22/10/2026 (Quina), obtidos de fonte declarada, com os mesmos parâmetros e `E` reiniciado em 1. Concursos até 22/12/2026 já eram conhecidos pelo mundo, mas não pelos arquivos deste repositório; os posteriores a 22/12/2026 são prospectivos.

## Ajustes proibidos

Sinais, betas, passo, aquecimento e limiares não mudam depois de ver o resultado. Mudança vira versão 3, avaliada só em concursos novos.
