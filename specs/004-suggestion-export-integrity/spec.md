# Feature Specification: Integridade das sugestões e exportações

**Feature Branch**: `004-suggestion-export-integrity`

**Created**: 2026-12-18

**Status**: Active

**Input**: Plano estrutural de melhorias das sugestões/exportações (alavancas A–D), com decisões de produto D1=A, D2=B, D3=A aprovadas pelo mantenedor.

## Contexto e decisões travadas

O Volante+ otimiza **cobertura combinatória a orçamento fixo** e, por Constituição I + evidência (`docs/estudos/previsibilidade/`), **não alega edge preditivo** sem Module B. Insatisfação com “resultados das exportações” veio sobretudo de desalinhamento expectativa × contrato real.

| ID | Decisão | Escolha |
|---|---|---|
| D1 | Reuso de dezenas entre jogos do lote | **A — sem reuso** em todas as plataformas (ótimo disjunto + Princípio V) |
| D2 | Fechamento Quina / +Mil fora da web | **B — recusa unificada** no curto prazo (mesmo motivo nas UIs) |
| D3 | O que o backtest mede | **A — medir o gerador de produção** no caminho “Usar estes dados”; lab avançado pode manter instrumento de frequência rotulado |

Relação com `specs/002-generation-five-families`: este épico reforça Família B (cobertura) e honestidade de contrato; **não** introduz Família C na geração.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Export e UI falam cobertura, não previsão (Priority: P1) 🎯 MVP

Quem gera jogos avulsos na web (e na extensão) vê, no mesmo painel do resultado, que o lote é seleção por cobertura sob modelo uniforme (ou estado explícito de pesos/manual), com ressalva de **sem alegação preditiva**. Ao copiar ou compartilhar um jogo, o texto exportado inclui um rodapé curto com a mesma mensagem e, quando disponível, a chance de algum prêmio do lote.

**Why this priority**: maior desalinhamento percepção × realidade; baixo risco estatístico; desbloqueia as demais fases.

**Independent Test**: Gerar na home → ler painel de cobertura + disclaimer → Copiar → clipboard contém dezenas e rodapé sem alegação preditiva.

**Acceptance Scenarios**:

1. **Given** um lote avulso gerado na web, **When** o usuário lê o painel de cobertura, **Then** vê contagem/chance e estado `historyEnabled` / manual / desabilitado, mais disclaimer de sem alegação preditiva no mesmo painel.
2. **Given** um lote gerado, **When** copia ou compartilha um jogo, **Then** o texto inclui as dezenas (e trevos se houver) e um rodapé com framing de cobertura / sem alegação preditiva.
3. **Given** a extensão gera jogos, **When** o usuário copia um jogo, **Then** o texto inclui o mesmo tipo de rodapé (sem alegação preditiva).
4. **Given** Module B não aprovou alegação, **When** qualquer tela do Volante descreve o lote, **Then** nenhuma copy alega superioridade preditiva.

---

### User Story 2 - Honestidade de tamanho de lote (Priority: P2)

Quem pede N jogos vê, antes e depois de gerar, o máximo possível sem reuso de dezenas. Se o lote sair com M &lt; N, a UI e o texto exportado deixam isso explícito. Web e Kotlin usam a mesma política **sem reuso** (D1).

**Why this priority**: evita expectativa falsa de N jogos; fecha assimetria web↔Kotlin.

**Independent Test**: Pool/universo que só cabe M &lt; N → UI alerta → export menciona M de N.

**Acceptance Scenarios**:

1. **Given** pedido de N jogos com capacidade M &lt; N, **When** gera, **Then** a UI não afirma N jogos entregues.
2. **Given** a mesma restrição no Kotlin, **When** gera, **Then** não reutiliza dezenas para “completar” N.

---

### User Story 3 - Medição alinhada à geração (Priority: P3)

O backtest do caminho “Usar estes dados” declara e usa a mesma `GenerationStrategy` de produção (`BACKTEST_TIERS` + unpopularity). O lab avançado pode expor instrumento de frequência pura com rótulo distinto (D3).

**Why this priority**: elimina a falsa conclusão “o backtest não ajuda o gerador”.

**Independent Test**: Relatório de backtest mostra a strategy; lote manual gerado na home usa a mesma.

---

### User Story 4 - Contrato de fechamento homogêneo (Priority: P4)

Em Android/desktop, pedidos de fechamento com garantia que as tabelas não provam (Quina, +Milionária com trevos) **recusam** com a mesma mensagem de contrato. Onde a garantia é prometida, `verifyClosure` passa. A UI deixa explícito que a garantia é condicional ao pool (D2).

**Why this priority**: maior superfície; depende de D2 já decidido como recusa unificada.

---

### User Story 5 - Frescor do histórico na sugestão (Priority: P5)

Quando o histórico usado for só seed, sync falhou, ou cache manual estiver prevalecendo, a UI avisa antes/ao gerar.

**Why this priority**: suporte; pode paralelizar após P1.

### Edge Cases

- Fechamento: export não deve misturar “chance de algum prêmio do lote disjunto” com “chance da garantia condicionar”.
- Clipboard sem permissão: falha já tratada; rodapé não muda o fluxo de erro.
- Lote sem `coverage` (fechamento): rodapé usa framing de garantia condicional, não `historyEnabled`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Texto de exportação de jogos (clipboard/share) DEVE incluir framing honesto (cobertura ou garantia condicional) e ausência de alegação preditiva quando Module B não aprovou.
- **FR-002**: Painel de resultado na web DEVE exibir disclaimer de sem alegação preditiva no mesmo bloco da cobertura.
- **FR-003**: Extensão DEVE reutilizar a mesma função pura de framing do engine web (sem duplicar copy divergente).
- **FR-004**: Política de geração sem reuso de dezenas DEVE ser a mesma em TypeScript e Kotlin (D1) — entregue na US2.
- **FR-005**: Backtest do caminho manual DEVE medir o gerador de produção ou rotular explicitamente o instrumento (D3) — US3.
- **FR-006**: Plataformas sem covering válido DEEM recusar com mensagem alinhada à web (D2) — US4.
- **FR-007**: Nenhuma FR deste épico autoriza nova alegação preditiva na UI.

### Key Entities

- **ExportFraming**: metadados do lote para rodapé (modo, cobertura/chance, estado histórico, garantia/pool).
- **CoverageValidation / coverage**: já existentes em `suggestionModel`.
- **ClosureContract**: já existente em `GameBatch.closure`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos caminhos de copy/share na web home e na extensão incluem rodapé de framing após a US1.
- **SC-002**: Revisão contra Constituição I: zero novas strings que aleguem edge sem Module B.
- **SC-003**: Após US2, teste automatizado falha se Kotlin reutilizar dezenas sob a política D1.
- **SC-004**: Após US3, o relatório de backtest do caminho manual nomeia a strategy de produção.
- **SC-005**: Docs (`CHANGELOG`, `docs/WEB.md` / `DESKTOP.md` / `golden-parity` conforme tocado) atualizados no mesmo PR de cada fatia.
