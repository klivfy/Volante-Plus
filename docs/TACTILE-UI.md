# Laboratório tátil

A rota `/laboratorio` demonstra a biblioteca `web/src/components/tactile-ui`.
Ela não entra no motor de geração, backtesting ou premiação.

## Tokens

- Física: `web/src/lib/motion-tokens.ts`
- Funções puras: `web/src/lib/tactile-physics.ts`
- CSS: `web/src/styles/motion.css`

Molas espaciais (`x`, `y`, `scale`, `rotate`) podem ter overshoot.
Efeitos (`opacity` e equivalentes via camada) usam ease-out sem bounce.

## Acessibilidade

- `prefers-reduced-motion` remove deformação, ímã, inclinação e ondas.
- O feedback funcional permanece em cor, texto e estado ARIA.
- Ímã só opera com `(hover: hover) and (pointer: fine)` e `pointerType === 'mouse'`.
