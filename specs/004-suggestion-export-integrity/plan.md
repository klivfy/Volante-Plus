# Implementation Plan: Integridade das sugestões e exportações

**Branch**: `004-suggestion-export-integrity` | **Date**: 2026-12-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-suggestion-export-integrity/spec.md`

## Summary

Alinhar o que o usuário **vê e exporta** com o contrato real do produto (cobertura / garantia condicional / sem alegação preditiva), depois fechar paridade de reuso (D1), medição (D3) e recusa de fechamento (D2). MVP = US1 (framing no export/UI).

## Technical Context

**Language/Version**: TypeScript (web/engine), Kotlin Multiplatform (`shared/`), Next.js 16

**Primary Dependencies**: MUI, i18next (`web/locales/pt-BR`), Vitest

**Storage**: N/A (framing é derivado do lote em memória; IndexedDB inalterado na US1)

**Testing**: `npm test` (vitest) em `web/src/engine/__tests__`; golden Kotlin quando US2/US4 tocarem `shared/`

**Target Platform**: Web PWA + extensão (US1); Android/desktop nas US2/US4

**Project Type**: Monorepo Volante+

**Performance Goals**: Formatação de export O(jogos); sem novo worker

**Constraints**: Constituição I/III/V; engine puro sem UI; copy em pt-BR

**Scale/Scope**: Home Volante, popup da extensão; depois VolanteViewModel Android/desktop

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Status |
|---|---|
| I — Sem alegação preditiva sem evidência | PASS — US1 reforça disclaimer; FR-007 |
| II — Pré-registro | N/A — sem novo teste de hipótese estatística na US1 |
| III — Controles +/− | N/A na US1; US3 se criar instrumento novo |
| IV — Procedência | PASS — US5 avisará seed/stale; US1 não inventa dado |
| V — Domínio único | PASS — framing em `web/src/engine/`; Kotlin só nas US2/US4 |
| VI — Docs de deps | N/A |

## Project Structure

### Documentation (this feature)

```text
specs/004-suggestion-export-integrity/
├── plan.md
├── research.md
├── spec.md
└── tasks.md
```

### Source Code (US1)

```text
web/src/engine/exportFraming.ts
web/src/engine/__tests__/exportFraming.test.ts
web/src/app/page.tsx
web/locales/pt-BR/common.json
extension/popup-app/src/components/PopupContent.tsx
docs/WEB.md
CHANGELOG.md
```

## Implementation slices

1. **US1 (este PR)**: `exportFraming` + UI + extensão + testes + docs
2. **US2**: truncamento explícito + Kotlin sem reuso
3. **US3**: backtest strategy = produção no caminho manual
4. **US4**: recusa unificada de fechamento
5. **US5**: avisos de frescor

## Complexity Tracking

Nenhuma violação constitucional a justificar.
