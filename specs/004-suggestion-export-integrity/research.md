# Research: 004-suggestion-export-integrity

## Decisões de produto (aprovadas 2026-12-18)

1. **D1 = A (sem reuso)** — Mantém o ótimo de cobertura disjunta documentado em `docs/estudos/cobertura/estudo.md` e unifica web↔Kotlin (hoje Kotlin pode reusar).
2. **D2 = B (recusa unificada)** — Evita portar tabelas Quina/trevos no curto prazo; Android/desktop já recusam em parte — alinhar copy.
3. **D3 = A (medir produção no caminho manual)** — Backtest/`Usar estes dados` deve refletir `BACKTEST_TIERS` + unpopularity; lab pode manter `FREQUENCY_TIERS` rotulado.

## Achados técnicos (US1)

- Home já usa `suggestCoveredBatch` e painel `coverage.*`; falta disclaimer explícito “sem alegação” no mesmo painel e no clipboard.
- `gameToText` em `page.tsx` exporta só dezenas/trevos.
- Extensão chama `generateGames` direto (sem `suggestCoveredBatch`); rodapé mínimo ainda aplica.
- `NO_CLAIM_DISCLAIMER` em `moduleC.ts` é longo demais para clipboard; US1 usa linha curta alinhada semanticamente, reutilizável do engine.

## Alternativas rejeitadas

- **CSV/PDF de jogos como meta**: fora de escopo; não resolve o desalinhamento de expectativa.
- **Ativar pesos históricos por padrão**: contradiz o estudo de previsibilidade e Constituição I.
- **Portar covering agora (D2=A)**: adiado; sem dono de tabelas+trevos+testes nesta fatia.
