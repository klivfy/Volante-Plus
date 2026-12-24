# Escopo da 002 sobre o código atual (23/12/2026)

Conferência por existência de código, não tarefa a tarefa. Este documento diz o
que ainda vale construir; `spec.md` continua sendo o registro da intenção
original.

| História | Já existe | Falta | Depende de |
|---|---|---|---|
| US1 Regras oficiais | Faixas e chances das três modalidades, prêmios fixos da +Milionária, preços | Arquivo único de regras oficiais com fonte e data | Conferir regulamentos da Caixa (acesso fora da nuvem) |
| US2 Jogos menos disputados | Heurística `unpopularity.ts` como desempate | Calibrar com dado brasileiro | Histórico de ganhadores e rateio, que o seed não guarda |
| US3 Valor do concurso | Próximo concurso com prêmio estimado; valor esperado com entrada manual na Análise Avançada | Retorno por real do concurso atual, junto do lote | Para estimar o número de apostas: arrecadação por concurso. Sem ela, só com o valor informado pela pessoa |
| US4 Lote e fechamento | Chance exata de algum prêmio, custo, contrato do fechamento | Fechamento com trevos; prêmio mínimo garantido em reais | Nada externo |
| US5 Laboratório de hipóteses | Módulo B, critério registrado e placar em concursos novos | Novos preditores | Pré-registro antes de olhar o dado |
| US6 Auditoria forense | Testes A1 a A3 e de rateio | Testes por globo, ordem de saída e local | Ordem de saída e local, que o seed não guarda |

## Ordem sugerida

1. **US3 com valor informado.** Junta o que já existe ao painel do lote, sempre
   com a ressalva de que o retorno médio é menor que o custo quando for o caso.
2. **Coleta de rateio e arrecadação** (acesso à Caixa fora da nuvem). Destrava
   US2 e a estimativa automática de US3.
3. **US4**, para o fechamento com trevos.
4. **US5 e US6** só com pergunta e critério escritos antes dos dados.

Nada aqui pode alegar vantagem preditiva sem evidência replicada
(constituição, Princípio I).
