# Interface tátil

As microinterações do Volante+ usam a biblioteca `web/src/components/tactile-ui`
nas telas do produto. A pasta guarda só o que está em uso: `ElasticSwitch`,
`HoldToConfirm`, `MorphActionButton` e `AppToast`. Não há rota separada de
laboratório.

## Onde entra

- Controle segmentado (modalidade, modo, garantia, trevos): indicador deslizante.
- Gerar jogos e executar backtest: botão com estado de progresso e largura estável.
- Avisos de cópia e erro na home: toast com entrada por transform e opacidade.
- Preferências de consentimento: interruptor elástico.
- Exclusão de dados locais: segurar para confirmar.
- Data de corte inválida no backtesting: empurrão tátil no campo.
- Troca de rota: View Transitions quando o navegador oferece.

## Tokens

- Física: `web/src/lib/motion-tokens.ts`
- CSS: `web/src/styles/motion.css`

Trocas frequentes, como o seletor de modalidade, usam 120 ms sem overshoot.
`prefers-reduced-motion` remove deformação e deslocamento; cor, texto e estado permanecem.
