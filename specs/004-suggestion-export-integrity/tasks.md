# Tasks: Integridade das sugestões e exportações

**Input**: Design documents from `/specs/004-suggestion-export-integrity/`

**Prerequisites**: plan.md, spec.md, research.md

**Tests**: Obrigatórios para código de engine (constituição / CLAUDE.md).

## Phase 1: Setup

- [x] T001 Criar `specs/004-suggestion-export-integrity/` (spec, plan, research, tasks) e `.specify/feature.json`
- [x] T002 Registrar decisões D1=A, D2=B, D3=A em spec/research

---

## Phase 2: Foundational

- [x] T003 [P] [US1] Criar `web/src/engine/exportFraming.ts` (formatação de jogo + rodapé de framing)
- [x] T004 [P] [US1] Testes em `web/src/engine/__tests__/exportFraming.test.ts`

---

## Phase 3: User Story 1 — Framing de cobertura (P1) 🎯 MVP

**Goal**: Export e UI falam cobertura / sem alegação preditiva

- [x] T005 [US1] Strings em `web/locales/pt-BR/common.json` (disclaimer cobertura, rodapé export, strategyNote)
- [x] T006 [US1] Integrar framing em `web/src/app/page.tsx` (painel + copy/share)
- [x] T007 [US1] Integrar framing em `extension/popup-app/src/components/PopupContent.tsx`
- [x] T008 [US1] Atualizar `CHANGELOG.md` e `docs/WEB.md`
- [x] T009 [US1] Rodar `npm test` (vitest) no pacote web (`exportFraming.test.ts` OK)

**Checkpoint MVP**: US1 pronta para PR

---

## Phase 4: User Story 2 — Honestidade do lote (P2)

- [ ] T010 [US2] UI: mostrar maxDistinctGames e alerta M&lt;N com texto no export
- [ ] T011 [US2] Kotlin: remover reuso de dezenas; espelhar política web
- [ ] T012 [US2] Testes TS + Kotlin / nota em `docs/golden-parity.md`

---

## Phase 5: User Story 3 — Medição alinhada (P3)

- [ ] T013 [US3] Backtest caminho manual usa/strategy declara `BACKTEST_TIERS`
- [ ] T014 [US3] Lab avançado: rótulo distinto se mantiver `FREQUENCY_TIERS`
- [ ] T015 [US3] Testes + docs

---

## Phase 6: User Story 4 — Fechamento homogêneo (P4)

- [ ] T016 [US4] Unificar mensagens de recusa Android/desktop com contrato web
- [ ] T017 [US4] Docs DESKTOP / CHANGELOG / assimetrias golden

---

## Phase 7: User Story 5 — Frescor (P5)

- [ ] T018 [US5] Avisos seed/sync/cache manual na home (e extensão se aplicável)

---

## Dependencies

US1 → (US2 ∥ US5) → US3 → US4 (US4 pode começar após US1 se só copy de recusa)

## Parallel opportunities

- T003 ∥ T004
- T010 web ∥ T011 Kotlin após contrato de mensagem
- T018 ∥ T010
